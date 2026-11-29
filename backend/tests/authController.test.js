const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');
const prisma = require('../src/config/db');
const authController = require('../src/controllers/authController');

function createMockRes() {
    return {
        statusCode: 200,
        body: null,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(payload) {
            this.body = payload;
            return this;
        }
    };
}

test('register persists Kannada/Hindi/English names, 10-digit phones, and profile locations accurately', async () => {
    const originalUserFindUnique = prisma.user.findUnique;
    const originalTransaction = prisma.$transaction;
    const originalHash = bcrypt.hash;

    const createdUsers = [];
    const createdFarmerProfiles = [];
    const createdBuyerProfiles = [];

    prisma.user.findUnique = async () => null;
    bcrypt.hash = async () => 'hashed_pwd';
    prisma.$transaction = async (cb) => {
        const tx = {
            user: {
                create: async ({ data }) => {
                    const user = { id: `user-${createdUsers.length + 1}`, ...data };
                    createdUsers.push(user);
                    return user;
                }
            },
            farmerProfile: {
                create: async ({ data }) => {
                    createdFarmerProfiles.push(data);
                    return data;
                }
            },
            buyerProfile: {
                create: async ({ data }) => {
                    createdBuyerProfiles.push(data);
                    return data;
                }
            }
        };
        return cb(tx);
    };

    try {
        const farmerRes = createMockRes();
        await authController.register({
            body: {
                name: '  ರಮೇಶ್   ಗೌಡ ',
                phone: '+91 98450-12345',
                password: 'Password@123',
                role: 'FARMER',
                language: 'kn',
                location: 'ಮಂಡ್ಯ, ಕರ್ನಾಟಕ'
            }
        }, farmerRes);

        assert.equal(farmerRes.statusCode, 201);
        assert.equal(createdUsers[0].name, 'ರಮೇಶ್ ಗೌಡ');
        assert.equal(createdUsers[0].phone, '9845012345');
        assert.equal(createdUsers[0].language, 'kn');
        assert.equal(createdFarmerProfiles[0].farmLocation, 'ಮಂಡ್ಯ, ಕರ್ನಾಟಕ');

        const buyerRes = createMockRes();
        await authController.register({
            body: {
                name: 'रमेश गौड़ा',
                phone: '9845054321',
                password: 'Password@123',
                role: 'BUYER',
                language: 'hi',
                location: 'नासिक, महाराष्ट्र'
            }
        }, buyerRes);

        assert.equal(buyerRes.statusCode, 201);
        assert.equal(createdUsers[1].name, 'रमेश गौड़ा');
        assert.equal(createdBuyerProfiles[0].location, 'नासिक, महाराष्ट्र');
    } finally {
        prisma.user.findUnique = originalUserFindUnique;
        prisma.$transaction = originalTransaction;
        bcrypt.hash = originalHash;
    }
});

test('register rejects invalid 10-digit phones and invalid names before writing to DB', async () => {
    const originalTransaction = prisma.$transaction;
    let dbWriteCalled = false;
    prisma.$transaction = async () => {
        dbWriteCalled = true;
        throw new Error('Should not be called');
    };

    try {
        const badPhoneRes = createMockRes();
        await authController.register({
            body: {
                name: 'Ravi Kumar',
                phone: '984501234',
                password: 'Password@123',
                role: 'BUYER',
                location: 'Mandya'
            }
        }, badPhoneRes);
        assert.equal(badPhoneRes.statusCode, 400);
        assert.equal(dbWriteCalled, false);

        const badNameRes = createMockRes();
        await authController.register({
            body: {
                name: '12345',
                phone: '9845012345',
                password: 'Password@123',
                role: 'FARMER',
                location: 'Mandya'
            }
        }, badNameRes);
        assert.equal(badNameRes.statusCode, 400);
        assert.equal(dbWriteCalled, false);
    } finally {
        prisma.$transaction = originalTransaction;
    }
});
