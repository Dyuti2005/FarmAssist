const prisma = require('../config/db');

const getCategory = (name = '') => {
    const value = name.toLowerCase();
    if (/wheat|rice|maize|corn|grain/.test(value)) return 'Grains';
    if (/chickpea|dal|pulse|lentil|gram/.test(value)) return 'Pulses';
    if (/mustard|chili|chilli|cardamom|spice|turmeric/.test(value)) return 'Spices';
    if (/soybean|sunflower|oilseed/.test(value)) return 'Oilseeds';
    if (/apple|mango|tomato|onion|potato|grape|fruit|vegetable/.test(value)) return 'Fruits & Veg';
    if (/cotton|jute/.test(value)) return 'Fibers';
    return 'Other';
};

const listingInclude = {
    farmer: {
        select: {
            id: true,
            name: true,
            farmerProfile: { select: { farmLocation: true, farmSize: true } }
        }
    },
    crop: {
        select: {
            id: true,
            cropName: true,
            variety: true,
            cultivationArea: true,
            soilType: true,
            irrigationMethod: true,
            status: true,
            sowingDate: true,
            actualHarvestDate: true,
            expectedHarvestDate: true,
            passports: { select: { blockchainStatus: true } }
        }
    }
};

// Get Marketplace listings
exports.getMarketplace = async (req, res) => {
    try {
        const { search, category } = req.query;

        // Ensure the user is a BUYER
        const user = await prisma.user.findUnique({ where: { id: req.user.userId } });
        if (!user || user.role !== 'BUYER') {
            return res.status(403).json({ success: false, message: "Unauthorized access. Only buyers can view marketplace." });
        }

        const conditions = [];
        const filters = { status: 'AVAILABLE', quantity: { gt: 0 } };
        if (search?.trim()) {
            const term = search.trim();
            conditions.push({
                OR: [
                    { productName: { contains: term, mode: 'insensitive' } },
                    { crop: { is: { cropName: { contains: term, mode: 'insensitive' } } } },
                    { crop: { is: { variety: { contains: term, mode: 'insensitive' } } } }
                ]
            });
        }

        if (category && category !== 'All') {
            const catMap = {
                'Grains': ['wheat', 'rice', 'maize', 'corn', 'grain'],
                'Pulses': ['chickpea', 'dal', 'pulse', 'lentil'],
                'Spices': ['mustard', 'chili', 'cardamom', 'spice'],
                'Oilseeds': ['soybean', 'sunflower', 'oil'],
                'Fruits & Veg': ['apple', 'mango', 'tomato', 'onion', 'potato'],
                'Fibers': ['cotton', 'jute']
            };

            const keywords = catMap[category] || [];
            if (keywords.length > 0) {
                const categoryConditions = keywords.flatMap((keyword) => [
                    { productName: { contains: keyword, mode: 'insensitive' } },
                    { crop: { is: { cropName: { contains: keyword, mode: 'insensitive' } } } }
                ]);
                conditions.push({ OR: categoryConditions });
            }
        }
        if (conditions.length) filters.AND = conditions;

        // Fetch products, hiding sensitive farmer data. Just include basic farmer profile info needed for UI.
        const products = await prisma.product.findMany({
            where: filters,
            include: {
                ...listingInclude
            },
            orderBy: { createdAt: 'desc' }
        });

        // Map to front-end expected format
        const formatted = products.map(p => ({
            id: p.id,
            title: p.productName,
            category: getCategory(p.crop?.cropName || p.productName),
            price: p.price ? `₹${p.price}/${p.unit}` : 'Contact for price',
            unit: p.unit,
            priceValue: p.price,
            qty: `${p.quantity} ${p.unit}`,
            quantity: p.quantity,
            status: p.status,
            loc: p.farmer?.farmerProfile?.farmLocation || 'Unknown Location',
            farmer: p.farmer?.name || 'Verified Farmer',
            farmerId: p.farmerId,
            farmSize: p.farmer?.farmerProfile?.farmSize || null,
            cropId: p.crop?.id || null,
            cropName: p.crop?.cropName || null,
            grade: p.crop?.variety || 'Standard',
            cultivationArea: p.crop?.cultivationArea ?? null,
            soilType: p.crop?.soilType || null,
            irrigationMethod: p.crop?.irrigationMethod || null,
            growthStage: p.crop?.status || null,
            sowingDate: p.crop?.sowingDate || null,
            harvestDate: p.crop?.actualHarvestDate ? new Date(p.crop.actualHarvestDate).toLocaleDateString() : (p.crop?.expectedHarvestDate ? new Date(p.crop.expectedHarvestDate).toLocaleDateString() : 'N/A'),
            verified: Boolean(p.crop?.passports?.some(passport => passport.blockchainStatus === 'VERIFIED'))
        }));

        res.json({ success: true, products: formatted });
    } catch (e) {
        console.error(e);
        res.status(500).json({ success: false, message: "Failed to fetch marketplace data" });
    }
};

exports.getProductById = async (req, res) => {
    try {
        const { id } = req.params;
        const user = await prisma.user.findUnique({ where: { id: req.user.userId } });

        if (!user || user.role !== 'BUYER') {
            return res.status(403).json({ success: false, message: "Unauthorized access. Only buyers can view marketplace details." });
        }

        const p = await prisma.product.findFirst({
            where: { id, status: 'AVAILABLE', quantity: { gt: 0 } },
            include: listingInclude
        });

        if (!p) {
            return res.status(404).json({ success: false, message: "Product not found or unavailable." });
        }

        const formatted = {
            id: p.id,
            title: p.productName,
            category: getCategory(p.crop?.cropName || p.productName),
            price: p.price,
            unit: p.unit,
            quantity: p.quantity,
            status: p.status,
            loc: p.farmer?.farmerProfile?.farmLocation || 'Unknown Location',
            farmSize: p.farmer?.farmerProfile?.farmSize || 'N/A',
            farmer: p.farmer?.name || 'Verified Farmer',
            farmerId: p.farmerId,
            cropId: p.crop?.id || null,
            cropName: p.crop?.cropName || null,
            variety: p.crop?.variety || 'Standard',
            cultivationArea: p.crop?.cultivationArea ?? null,
            soilType: p.crop?.soilType || null,
            irrigationMethod: p.crop?.irrigationMethod || null,
            growthStage: p.crop?.status || null,
            sowingDate: p.crop?.sowingDate || null,
            harvestDate: p.crop?.actualHarvestDate ? new Date(p.crop.actualHarvestDate).toLocaleDateString() : (p.crop?.expectedHarvestDate ? new Date(p.crop.expectedHarvestDate).toLocaleDateString() : 'N/A'),
            verified: Boolean(p.crop?.passports?.some(passport => passport.blockchainStatus === 'VERIFIED'))
        };

        res.json({ success: true, product: formatted });
    } catch (e) {
        console.error(e);
        res.status(500).json({ success: false, message: "Failed to fetch product details" });
    }
};

