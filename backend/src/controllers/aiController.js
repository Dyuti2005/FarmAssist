const prisma = require('../config/db');
const { askTwinAI, askBuyerAI, translateChatMessages, LEGACY_ERROR_REPLIES } = require('../services/aiService');
const { generateInsights } = require('../services/farmIntelligenceEngine');

const SUPPORTED_LANGUAGES = ['en', 'kn', 'hi'];
const GEOCODE_TTL_MS = 24 * 60 * 60 * 1000;
const WEATHER_TTL_MS = 15 * 60 * 1000;
const geocodeCache = new Map();
const weatherCache = new Map();

const WX_CODE_MAP = {
    0: 'Clear',
    1: 'Mainly Clear',
    2: 'Partly Cloudy',
    3: 'Overcast',
    45: 'Fog',
    48: 'Depositing Rime Fog',
    51: 'Light Drizzle',
    53: 'Moderate Drizzle',
    55: 'Dense Drizzle',
    61: 'Slight Rain',
    63: 'Moderate Rain',
    65: 'Heavy Rain',
    80: 'Slight Rain Showers',
    81: 'Moderate Rain Showers',
    82: 'Violent Rain Showers',
    95: 'Thunderstorm'
};

const normalizeLanguage = (language, fallback = 'en') => (
    SUPPORTED_LANGUAGES.includes(language) ? language : fallback
);

const compactObj = (obj) => {
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
        if (v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0)) {
            out[k] = v;
        }
    }
    return out;
};

const isLegacySeededTwin = (twin) => Boolean(
    twin &&
    twin.healthScore === 92 &&
    twin.healthStatus === 'Excellent' &&
    twin.soilPh === 6.5 &&
    twin.soilOrganicMatter === 2.1 &&
    twin.soilN === 14 &&
    twin.soilP === 32 &&
    twin.soilK === 18
);

const resolveOrderStatus = (items = [], fallback = 'PENDING') => {
    const statuses = items.map((item) => item.status).filter(Boolean);
    if (!statuses.length) return fallback;
    if (statuses.every((status) => status === 'COMPLETED')) return 'COMPLETED';
    if (statuses.every((status) => status === 'CANCELLED' || status === 'REJECTED')) return 'CANCELLED';
    if (statuses.every((status) => status === statuses[0])) return statuses[0];
    if (statuses.includes('DISPATCHED')) return 'DISPATCHED';
    if (statuses.includes('CONFIRMED')) return 'CONFIRMED';
    return fallback || 'PENDING';
};

async function fetchWeatherContext(farmLocation) {
    if (!farmLocation || typeof farmLocation !== 'string' || !farmLocation.trim()) return null;
    const key = farmLocation.trim().toLowerCase();
    const now = Date.now();

    const cachedWx = weatherCache.get(key);
    if (cachedWx && cachedWx.expiresAt > now) {
        return cachedWx.data;
    }

    try {
        let coords = geocodeCache.get(key);
        if (!coords || coords.expiresAt <= now) {
            const geoRes = await fetch(
                `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(farmLocation.trim())}&count=1&language=en&format=json`,
                { signal: AbortSignal.timeout(1800) }
            );
            const geoData = await geoRes.json();
            const place = geoData?.results?.[0];
            if (!place) return null;
            coords = { lat: place.latitude, lon: place.longitude, expiresAt: now + GEOCODE_TTL_MS };
            geocodeCache.set(key, coords);
        }

        const wxRes = await fetch(
            `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}&current=temperature_2m,relative_humidity_2m,precipitation,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto`,
            { signal: AbortSignal.timeout(1800) }
        );
        const wxData = await wxRes.json();
        if (!wxData?.current) return null;

        const getDesc = (code) => WX_CODE_MAP[code] || 'Variable';
        const forecast = [];
        const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        if (Array.isArray(wxData?.daily?.time)) {
            for (let i = 0; i < Math.min(3, wxData.daily.time.length); i += 1) {
                const date = new Date(wxData.daily.time[i]);
                const avgTemp = Math.round((wxData.daily.temperature_2m_max[i] + wxData.daily.temperature_2m_min[i]) / 2);
                forecast.push({
                    day: i === 0 ? 'Today' : days[date.getDay()],
                    temp: `${avgTemp}°C`,
                    cond: getDesc(wxData.daily.weather_code[i])
                });
            }
        }

        const result = {
            current: compactObj({
                temperature: wxData.current.temperature_2m == null ? null : `${Math.round(wxData.current.temperature_2m)}°C`,
                humidity: wxData.current.relative_humidity_2m == null ? null : `${Math.round(wxData.current.relative_humidity_2m)}%`,
                rainfall: wxData.current.precipitation == null ? null : `${Number(wxData.current.precipitation).toFixed(1)} mm`,
                description: getDesc(wxData.current.weather_code)
            }),
            forecast
        };

        weatherCache.set(key, { data: result, expiresAt: now + WEATHER_TTL_MS });
        return result;
    } catch (e) {
        console.warn('Weather lookup skipped in AI controller:', e.message);
        return null;
    }
}

async function buildFarmerContext(userId, language) {
    const [user, profile, crops] = await Promise.all([
        prisma.user.findUnique({ where: { id: userId }, select: { name: true } }),
        prisma.farmerProfile.findUnique({
            where: { userId },
            select: { farmLocation: true, farmSize: true, soilType: true, irrigationType: true }
        }),
        prisma.crop.findMany({
            where: { farmerId: userId },
            select: {
                cropName: true,
                variety: true,
                cultivationArea: true,
                soilType: true,
                irrigationMethod: true,
                status: true,
                sowingDate: true,
                expectedHarvestDate: true,
                actualHarvestDate: true,
                passports: {
                    select: {
                        passportNumber: true,
                        blockchainStatus: true,
                        blockchainNetwork: true,
                        blockchainTransactionHash: true
                    },
                    orderBy: { createdAt: 'desc' }
                },
                digitalTwin: {
                    select: {
                        twinStatus: true,
                        farmStatus: true,
                        season: true,
                        healthScore: true,
                        healthStatus: true,
                        soilPh: true,
                        soilOrganicMatter: true,
                        soilN: true,
                        soilP: true,
                        soilK: true,
                        lastSoilTestDate: true,
                        activities: {
                            select: { activityType: true, date: true, status: true },
                            orderBy: { date: 'desc' },
                            take: 3
                        }
                    }
                }
            },
            orderBy: { createdAt: 'desc' },
            take: 10
        })
    ]);

    const primaryCrop = crops[0] || null;
    const weatherData = await fetchWeatherContext(profile?.farmLocation);

    const primaryTwin = primaryCrop?.digitalTwin && !isLegacySeededTwin(primaryCrop.digitalTwin)
        ? primaryCrop.digitalTwin
        : { activities: primaryCrop?.digitalTwin?.activities || [] };

    const insights = primaryCrop
        ? generateInsights(primaryTwin, weatherData, primaryCrop).filter((i) => i.type !== 'info')
        : [];

    const digitalTwins = crops
        .filter((crop) => crop.digitalTwin)
        .map((crop) => {
            const twin = crop.digitalTwin;
            const legacy = isLegacySeededTwin(twin);
            return compactObj({
                cropName: crop.cropName,
                twinStatus: twin.twinStatus,
                farmStatus: twin.farmStatus,
                season: twin.season,
                healthScore: legacy ? null : twin.healthScore,
                healthStatus: legacy ? null : twin.healthStatus,
                soilPh: legacy ? null : twin.soilPh,
                soilOrganicMatter: legacy ? null : twin.soilOrganicMatter,
                soilN: legacy ? null : twin.soilN,
                soilP: legacy ? null : twin.soilP,
                soilK: legacy ? null : twin.soilK,
                lastSoilTestDate: legacy ? null : twin.lastSoilTestDate,
                recentActivities: twin.activities || []
            });
        });

    const cropPassports = crops.flatMap((crop) =>
        (crop.passports || []).map((passport) => compactObj({
            cropName: crop.cropName,
            variety: crop.variety,
            passportNumber: passport.passportNumber,
            blockchainStatus: passport.blockchainStatus,
            blockchainNetwork: passport.blockchainNetwork,
            blockchainTransactionHash: passport.blockchainTransactionHash
        }))
    );

    return {
        farmerName: user?.name || 'Farmer',
        location: profile?.farmLocation || null,
        farmSize: profile?.farmSize || null,
        profileSoilType: profile?.soilType || null,
        profileIrrigationType: profile?.irrigationType || null,
        language,
        crops: crops.map((crop) => compactObj({
            cropName: crop.cropName,
            variety: crop.variety,
            cultivationArea: crop.cultivationArea,
            soilType: crop.soilType || profile?.soilType,
            irrigationMethod: crop.irrigationMethod || profile?.irrigationType,
            growthStage: crop.status,
            sowingDate: crop.sowingDate,
            expectedHarvestDate: crop.expectedHarvestDate,
            actualHarvestDate: crop.actualHarvestDate
        })),
        digitalTwins,
        cropPassports,
        weather: weatherData,
        insights
    };
}

async function buildBuyerContext(userId, language) {
    const [user, products, cartItems, orders, watchlistItems] = await Promise.all([
        prisma.user.findUnique({
            where: { id: userId },
            select: {
                name: true,
                buyerProfile: { select: { companyName: true, businessType: true, location: true } }
            }
        }),
        prisma.product.findMany({
            where: { status: 'AVAILABLE', quantity: { gt: 0 } },
            select: {
                productName: true,
                price: true,
                unit: true,
                quantity: true,
                farmer: {
                    select: {
                        name: true,
                        farmerProfile: { select: { farmLocation: true } }
                    }
                },
                crop: {
                    select: {
                        cropName: true,
                        variety: true,
                        passports: { select: { passportNumber: true, blockchainStatus: true } }
                    }
                }
            },
            orderBy: { createdAt: 'desc' },
            take: 25
        }),
        prisma.cartItem.findMany({
            where: { buyerId: userId },
            select: {
                quantity: true,
                priceAtAdd: true,
                product: {
                    select: {
                        productName: true,
                        price: true,
                        unit: true,
                        status: true,
                        farmer: {
                            select: {
                                name: true,
                                farmerProfile: { select: { farmLocation: true } }
                            }
                        }
                    }
                }
            },
            orderBy: { createdAt: 'desc' }
        }),
        prisma.order.findMany({
            where: { buyerId: userId },
            select: {
                id: true,
                status: true,
                totalAmount: true,
                createdAt: true,
                blockchainStatus: true,
                items: {
                    select: {
                        productName: true,
                        variety: true,
                        quantity: true,
                        unit: true,
                        priceAtOrder: true,
                        subtotal: true,
                        status: true,
                        product: {
                            select: {
                                farmer: {
                                    select: {
                                        name: true,
                                        farmerProfile: { select: { farmLocation: true } }
                                    }
                                }
                            }
                        }
                    }
                },
                payments: {
                    select: { status: true },
                    orderBy: { createdAt: 'desc' },
                    take: 1
                }
            },
            orderBy: { createdAt: 'desc' },
            take: 10
        }),
        prisma.watchlistItem.findMany({
            where: { buyerId: userId },
            select: {
                product: {
                    select: { productName: true, price: true, unit: true, quantity: true, status: true }
                }
            },
            orderBy: { createdAt: 'desc' },
            take: 15
        })
    ]);

    const formattedCart = cartItems.map((item) => {
        const unitPrice = item.product?.price ?? item.priceAtAdd;
        return compactObj({
            product: item.product?.productName || 'Unknown Product',
            qty: item.quantity,
            unit: item.product?.unit || 'kg',
            price: unitPrice,
            subtotal: Math.round(item.quantity * unitPrice * 100) / 100,
            status: item.product?.status || 'UNKNOWN',
            farmer: item.product?.farmer?.name,
            location: item.product?.farmer?.farmerProfile?.farmLocation
        });
    });

    const cartTotal = Math.round(
        formattedCart.reduce((sum, item) => sum + (item.subtotal || 0), 0) * 100
    ) / 100;

    return {
        language,
        buyer: compactObj({
            name: user?.name || 'Buyer',
            company: user?.buyerProfile?.companyName,
            type: user?.buyerProfile?.businessType,
            location: user?.buyerProfile?.location
        }),
        marketplaceProducts: products.map((p) => compactObj({
            productName: p.productName,
            pricePerUnit: p.price,
            unit: p.unit,
            availableQuantity: p.quantity,
            farmerName: p.farmer?.name || 'Verified Farmer',
            farmerLocation: p.farmer?.farmerProfile?.farmLocation || 'Not recorded',
            variety: p.crop?.variety,
            passportVerified: Boolean(p.crop?.passports?.some((pp) => pp.blockchainStatus === 'VERIFIED'))
        })),
        cartItems: formattedCart,
        cartTotal,
        orders: orders.map((o) => compactObj({
            displayId: `FC-ORD-${o.id.slice(-8).toUpperCase()}`,
            status: resolveOrderStatus(o.items, o.status),
            totalAmount: o.totalAmount,
            createdAt: o.createdAt,
            blockchainStatus: o.blockchainStatus,
            paymentStatus: o.payments?.[0]?.status,
            items: o.items.map((item) => compactObj({
                productName: item.productName,
                quantity: item.quantity,
                unit: item.unit,
                priceAtOrder: item.priceAtOrder,
                subtotal: item.subtotal,
                farmerName: item.product?.farmer?.name,
                farmerLocation: item.product?.farmer?.farmerProfile?.farmLocation
            }))
        })),
        watchlist: watchlistItems.map((w) => compactObj({
            productName: w.product?.productName,
            pricePerUnit: w.product?.price,
            unit: w.product?.unit,
            availableQuantity: w.product?.quantity,
            status: w.product?.status
        }))
    };
}

async function buildAssistantContext({ role, userId, language }) {
    if (role === 'BUYER') {
        return buildBuyerContext(userId, language);
    }

    return buildFarmerContext(userId, language);
}

async function generateAssistantReply({ role, userId, message, language, previousMessages = [], contextData }) {
    const context = contextData || await buildAssistantContext({ role, userId, language });
    if (role === 'BUYER') {
        return askBuyerAI(message, context, previousMessages);
    }

    return askTwinAI(message, context, previousMessages);
}

async function syncConversationLanguage(conversation, language) {
    const messages = await prisma.chatMessage.findMany({
        where: { conversationId: conversation.id },
        orderBy: { createdAt: 'asc' }
    });
    const visibleMessages = messages.filter((message) => !LEGACY_ERROR_REPLIES.has(message.content));
    if (conversation.language === language) {
        return { conversation, messages: visibleMessages };
    }

    const translatedMessages = await translateChatMessages(visibleMessages, language);
    const operations = translatedMessages.map((message) => prisma.chatMessage.update({
        where: { id: message.id },
        data: { content: message.content }
    }));
    operations.push(prisma.conversation.update({
        where: { id: conversation.id },
        data: { language }
    }));

    const results = await prisma.$transaction(operations);
    return {
        conversation: results[results.length - 1],
        messages: results.slice(0, -1)
    };
}

exports.chat = async (req, res) => {
    try {
        const { message, language } = req.body;
        const { userId, role } = req.user;

        if (!message || typeof message !== 'string' || message.trim() === '') {
            return res.status(400).json({ success: false, message: 'Invalid or empty message provided.' });
        }

        const safeLang = normalizeLanguage(language, 'en');
        const reply = await generateAssistantReply({
            role,
            userId,
            message: message.trim(),
            language: safeLang
        });

        res.json({ success: true, reply });
    } catch (error) {
        console.error('AI Controller Error:', error.message);
        const status = error.statusCode || 503;
        res.status(status).json({
            success: false,
            message: error.message || 'Failed to generate AI response.'
        });
    }
};

exports.getConversations = async (req, res) => {
    try {
        const conversations = await prisma.conversation.findMany({
            where: { userId: req.user.userId },
            orderBy: { updatedAt: 'desc' }
        });
        res.json({ success: true, conversations });
    } catch (e) {
        res.status(500).json({ success: false, message: 'Failed to fetch conversations.' });
    }
};

exports.createConversation = async (req, res) => {
    try {
        const { title, language } = req.body;
        const safeLang = normalizeLanguage(language, 'en');

        const conv = await prisma.conversation.create({
            data: {
                userId: req.user.userId,
                title: (typeof title === 'string' && title.trim()) ? title.trim() : 'New Conversation',
                language: safeLang
            }
        });
        res.json({ success: true, conversation: conv });
    } catch (e) {
        res.status(500).json({ success: false, message: 'Failed to create conversation.' });
    }
};

exports.getMessages = async (req, res) => {
    try {
        const { id } = req.params;
        const conv = await prisma.conversation.findFirst({ where: { id, userId: req.user.userId } });
        if (!conv) return res.status(404).json({ success: false, message: 'Conversation not found.' });

        const messages = await prisma.chatMessage.findMany({
            where: { conversationId: id },
            orderBy: { createdAt: 'asc' }
        });

        const cleanedMessages = messages.filter((m) => !LEGACY_ERROR_REPLIES.has(m.content));
        res.json({ success: true, messages: cleanedMessages });
    } catch (e) {
        res.status(500).json({ success: false, message: 'Failed to fetch messages.' });
    }
};

exports.updateConversationLanguage = async (req, res) => {
    try {
        const { id } = req.params;
        const { language } = req.body;

        if (!SUPPORTED_LANGUAGES.includes(language)) {
            return res.status(400).json({ success: false, message: 'Unsupported language value provided.' });
        }

        const conv = await prisma.conversation.findFirst({ where: { id, userId: req.user.userId } });
        if (!conv) return res.status(404).json({ success: false, message: 'Conversation not found.' });

        const { conversation: updated, messages } = await syncConversationLanguage(conv, language);
        res.json({ success: true, message: 'Language updated successfully.', conversation: updated, messages });
    } catch (e) {
        console.error('Conversation language update error:', e.message);
        res.status(500).json({ success: false, message: 'Failed to update conversation language.' });
    }
};

exports.deleteConversation = async (req, res) => {
    try {
        const { id } = req.params;
        const conv = await prisma.conversation.findFirst({ where: { id, userId: req.user.userId } });
        if (!conv) return res.status(404).json({ success: false, message: 'Conversation not found.' });

        await prisma.conversation.delete({ where: { id } });
        res.json({ success: true, message: 'Deleted successfully.' });
    } catch (e) {
        res.status(500).json({ success: false, message: 'Failed to delete conversation.' });
    }
};

exports.addMessage = async (req, res) => {
    try {
        const { id } = req.params;
        const { message, language } = req.body;
        const { userId, role } = req.user;

        if (!message || typeof message !== 'string' || message.trim() === '') {
            return res.status(400).json({ success: false, message: 'Empty message.' });
        }

        let conv = await prisma.conversation.findFirst({ where: { id, userId } });

        if (!conv) return res.status(404).json({ success: false, message: 'Conversation not found.' });

        const requestedLang = SUPPORTED_LANGUAGES.includes(language) ? language : null;
        const activeLanguage = requestedLang || normalizeLanguage(conv.language, 'en');
        if (activeLanguage !== conv.language) {
            const synced = await syncConversationLanguage(conv, activeLanguage);
            conv = synced.conversation;
        }

        const recentDesc = await prisma.chatMessage.findMany({
            where: { conversationId: id },
            orderBy: { createdAt: 'desc' },
            take: 10
        });
        const previousMessages = recentDesc.reverse();

        const trimmedMessage = message.trim();
        const [[localizedMessage], contextData] = await Promise.all([
            translateChatMessages([{ content: trimmedMessage }], activeLanguage),
            buildAssistantContext({ role, userId, language: activeLanguage })
        ]);
        const aiResponse = await generateAssistantReply({
            role,
            userId,
            message: localizedMessage.content,
            language: activeLanguage,
            previousMessages,
            contextData
        });

        const [savedUserMsg, savedAiMsg] = await prisma.$transaction([
            prisma.chatMessage.create({
                data: { conversationId: id, sender: 'USER', content: localizedMessage.content }
            }),
            prisma.chatMessage.create({
                data: { conversationId: id, sender: 'ASSISTANT', content: aiResponse }
            }),
            prisma.conversation.update({
                where: { id },
                data: {
                    updatedAt: new Date(),
                    language: activeLanguage
                }
            })
        ]);

        res.json({
            success: true,
            reply: aiResponse,
            userMessageObj: savedUserMsg,
            messageObj: savedAiMsg,
            language: activeLanguage
        });
    } catch (error) {
        console.error('AI Generation Error:', error.message);
        const status = error.statusCode || 503;
        res.status(status).json({
            success: false,
            message: error.message || 'Failed to generate AI response. Please try again.'
        });
    }
};
