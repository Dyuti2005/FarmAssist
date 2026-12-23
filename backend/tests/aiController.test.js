const assert = require('node:assert/strict');
const { beforeEach, test } = require('node:test');

let nextMsgId = 1;
const state = {
    conversations: new Map(),
    messages: [],
    aiReply: 'Mocked AI response',
    aiError: null,
    lastAiCall: null
};

const prismaMock = {
    user: {
        findUnique: async ({ where }) => ({
            id: where.id,
            name: where.id === 'buyer-1' ? 'Radha Buyer' : 'Dyuti Farmer',
            buyerProfile: where.id === 'buyer-1'
                ? { companyName: 'FreshMart', businessType: 'Wholesale', location: 'Bengaluru' }
                : null
        })
    },
    farmerProfile: {
        findUnique: async ({ where }) => (
            where.userId === 'farmer-1'
                ? { userId: 'farmer-1', farmLocation: null, farmSize: '5 acres', soilType: 'red', irrigationType: 'drip' }
                : null
        )
    },
    crop: {
        findMany: async () => ([
            {
                id: 'crop-1',
                cropName: 'Wheat',
                variety: 'Khapli',
                cultivationArea: 3,
                soilType: 'red',
                irrigationMethod: 'drip',
                status: 'FLOWERING',
                sowingDate: new Date('2026-07-12T00:00:00.000Z'),
                expectedHarvestDate: new Date('2026-11-28T00:00:00.000Z'),
                actualHarvestDate: null,
                passports: [{ passportNumber: 'FC-PASS-001', blockchainStatus: 'VERIFIED', blockchainNetwork: 'polygon-amoy', blockchainTransactionHash: '0xabc' }],
                digitalTwin: {
                    twinStatus: 'Active',
                    farmStatus: 'FLOWERING',
                    season: 'Kharif',
                    healthScore: 86,
                    healthStatus: 'Good',
                    soilPh: 6.8,
                    soilOrganicMatter: 2.0,
                    soilN: 24,
                    soilP: 30,
                    soilK: 28,
                    lastSoilTestDate: null,
                    activities: [{ activityType: 'Irrigation', date: new Date('2026-11-20T00:00:00.000Z'), status: 'completed' }]
                }
            }
        ])
    },
    product: {
        findMany: async () => ([
            {
                id: 'prod-1',
                productName: 'Tomatoes',
                price: 25,
                unit: 'kg',
                quantity: 800,
                status: 'AVAILABLE',
                farmer: { name: 'Ramesh Gowda', farmerProfile: { farmLocation: 'Kolar, Karnataka', farmSize: '4' } },
                crop: { cropName: 'Tomato', variety: 'Hybrid', soilType: 'red', irrigationMethod: 'drip', status: 'HARVESTED', passports: [] }
            }
        ])
    },
    cartItem: {
        findMany: async () => ([
            {
                quantity: 10,
                priceAtAdd: 25,
                product: { productName: 'Tomatoes', price: 25, unit: 'kg', status: 'AVAILABLE', farmer: { name: 'Ramesh Gowda', farmerProfile: { farmLocation: 'Kolar, Karnataka' } } }
            }
        ])
    },
    order: {
        findMany: async () => ([
            {
                id: 'order-12345678',
                status: 'CONFIRMED',
                totalAmount: 250,
                createdAt: new Date('2026-11-28T00:00:00.000Z'),
                blockchainStatus: null,
                payments: [{ status: 'PAID', amount: 250, activePaymentMethod: 'checkout' }],
                items: [
                    {
                        productName: 'Tomatoes',
                        variety: 'Hybrid',
                        quantity: 10,
                        unit: 'kg',
                        priceAtOrder: 25,
                        subtotal: 250,
                        status: 'CONFIRMED',
                        product: { farmer: { name: 'Ramesh Gowda', farmerProfile: { farmLocation: 'Kolar, Karnataka' } } }
                    }
                ]
            }
        ])
    },
    watchlistItem: {
        findMany: async () => []
    },
    conversation: {
        findMany: async ({ where }) => [...state.conversations.values()].filter((c) => c.userId === where.userId),
        findFirst: async ({ where }) => {
            const c = state.conversations.get(where.id);
            return c && c.userId === where.userId ? c : null;
        },
        create: async ({ data }) => {
            const c = { id: `conv-${state.conversations.size + 1}`, ...data, createdAt: new Date(), updatedAt: new Date() };
            state.conversations.set(c.id, c);
            return c;
        },
        update: async ({ where, data }) => {
            const c = { ...state.conversations.get(where.id), ...data };
            state.conversations.set(where.id, c);
            return c;
        },
        delete: async ({ where }) => state.conversations.delete(where.id)
    },
    chatMessage: {
        findMany: async ({ where }) => state.messages.filter((m) => m.conversationId === where.conversationId),
        create: async ({ data }) => {
            const m = { id: `msg-${nextMsgId++}`, createdAt: new Date(), ...data };
            state.messages.push(m);
            return m;
        },
        update: async ({ where, data }) => {
            const message = state.messages.find((item) => item.id === where.id);
            Object.assign(message, data);
            return message;
        }
    },
    $transaction: async (ops) => Promise.all(ops)
};

const aiServiceMock = {
    LEGACY_ERROR_REPLIES: new Set(['I encountered an internal error reaching the farm assistant network.']),
    translateChatMessages: async (messages, language) => messages.map((message) => ({
        ...message,
        content: `${language}:${message.content}`
    })),
    askTwinAI: async (message, contextData, previousMessages) => {
        state.lastAiCall = { type: 'FARMER', message, contextData, previousMessages };
        if (state.aiError) throw state.aiError;
        return state.aiReply;
    },
    askBuyerAI: async (message, contextData, previousMessages) => {
        state.lastAiCall = { type: 'BUYER', message, contextData, previousMessages };
        if (state.aiError) throw state.aiError;
        return state.aiReply;
    }
};

const dbModulePath = require.resolve('../src/config/db');
const aiServicePath = require.resolve('../src/services/aiService');
require.cache[dbModulePath] = { id: dbModulePath, filename: dbModulePath, loaded: true, exports: prismaMock };
require.cache[aiServicePath] = { id: aiServicePath, filename: aiServicePath, loaded: true, exports: aiServiceMock };

const aiController = require('../src/controllers/aiController');

const invoke = async (handler, { userId = 'farmer-1', role = 'FARMER', params = {}, body = {} } = {}) => {
    let statusCode = 200;
    let payload;
    const req = { user: { userId, role }, params, body };
    const res = {
        status(code) { statusCode = code; return this; },
        json(data) { payload = data; return this; }
    };
    await handler(req, res);
    return { statusCode, payload };
};

beforeEach(() => {
    state.conversations.clear();
    state.messages = [];
    state.aiReply = 'Mocked AI response';
    state.aiError = null;
    state.lastAiCall = null;
    nextMsgId = 1;
});

test('farmer addMessage loads Digital Twin and Crop Passport context and syncs language', async () => {
    const convRes = await invoke(aiController.createConversation, {
        userId: 'farmer-1',
        role: 'FARMER',
        body: { title: 'Wheat Chat', language: 'en' }
    });
    assert.equal(convRes.statusCode, 200);
    const convId = convRes.payload.conversation.id;

    const msgRes = await invoke(aiController.addMessage, {
        userId: 'farmer-1',
        role: 'FARMER',
        params: { id: convId },
        body: { message: 'ನನ್ನ ಬೆಳೆಗೆ ಎಷ್ಟು ನೀರು ಬೇಕು?', language: 'kn' }
    });

    assert.equal(msgRes.statusCode, 200);
    assert.equal(msgRes.payload.success, true);
    assert.equal(msgRes.payload.language, 'kn');
    assert.equal(state.lastAiCall.type, 'FARMER');
    assert.equal(state.lastAiCall.message, 'kn:ನನ್ನ ಬೆಳೆಗೆ ಎಷ್ಟು ನೀರು ಬೇಕು?');
    assert.equal(state.lastAiCall.contextData.language, 'kn');
    assert.equal(state.lastAiCall.contextData.digitalTwins[0].soilPh, 6.8);
    assert.equal(state.lastAiCall.contextData.cropPassports[0].passportNumber, 'FC-PASS-001');
    assert.equal(state.messages.length, 2);
    assert.equal(state.messages[0].content, 'kn:ನನ್ನ ಬೆಳೆಗೆ ಎಷ್ಟು ನೀರು ಬೇಕು?');
});

test('buyer addMessage loads marketplace, cart, and order data from DB', async () => {
    const convRes = await invoke(aiController.createConversation, {
        userId: 'buyer-1',
        role: 'BUYER',
        body: { title: 'Buyer Chat', language: 'hi' }
    });
    const convId = convRes.payload.conversation.id;

    const msgRes = await invoke(aiController.addMessage, {
        userId: 'buyer-1',
        role: 'BUYER',
        params: { id: convId },
        body: { message: 'टमाटर की कीमत और मेरा ऑर्डर स्टेटस क्या है?' }
    });

    assert.equal(msgRes.statusCode, 200);
    assert.equal(state.lastAiCall.type, 'BUYER');
    assert.equal(state.lastAiCall.contextData.language, 'hi');
    assert.equal(state.lastAiCall.contextData.marketplaceProducts[0].farmerLocation, 'Kolar, Karnataka');
    assert.equal(state.lastAiCall.contextData.marketplaceProducts[0].pricePerUnit, 25);
    assert.equal(state.lastAiCall.contextData.cartTotal, 250);
    assert.equal(state.lastAiCall.contextData.orders[0].status, 'CONFIRMED');
});

test('changing conversation language translates saved user and assistant messages', async () => {
    const convRes = await invoke(aiController.createConversation, {
        userId: 'farmer-1',
        role: 'FARMER',
        body: { title: 'History translation', language: 'en' }
    });
    const convId = convRes.payload.conversation.id;
    state.messages.push(
        { id: 'user-msg', conversationId: convId, sender: 'USER', content: 'How much water does wheat need?', createdAt: new Date() },
        { id: 'assistant-msg', conversationId: convId, sender: 'ASSISTANT', content: 'Water it regularly.', createdAt: new Date() }
    );

    const result = await invoke(aiController.updateConversationLanguage, {
        userId: 'farmer-1',
        role: 'FARMER',
        params: { id: convId },
        body: { language: 'kn' }
    });

    assert.equal(result.statusCode, 200);
    assert.equal(result.payload.conversation.language, 'kn');
    assert.deepEqual(result.payload.messages.map((message) => message.content), [
        'kn:How much water does wheat need?',
        'kn:Water it regularly.'
    ]);
    assert.deepEqual(state.messages.map((message) => message.content), [
        'kn:How much water does wheat need?',
        'kn:Water it regularly.'
    ]);
});

test('AI failure returns error status and does not persist fake assistant message', async () => {
    const convRes = await invoke(aiController.createConversation, {
        userId: 'buyer-1',
        role: 'BUYER',
        body: { title: 'Failure Test', language: 'en' }
    });
    const convId = convRes.payload.conversation.id;

    const err = new Error('AI assistant service is temporarily unavailable.');
    err.statusCode = 503;
    state.aiError = err;

    const msgRes = await invoke(aiController.addMessage, {
        userId: 'buyer-1',
        role: 'BUYER',
        params: { id: convId },
        body: { message: 'What is available?' }
    });

    assert.equal(msgRes.statusCode, 503);
    assert.equal(msgRes.payload.success, false);
    assert.equal(state.messages.length, 0);
});
