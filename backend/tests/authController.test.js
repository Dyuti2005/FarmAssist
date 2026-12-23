const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');
const prisma = require('../src/config/db');
const authController = require('../src/controllers/authController');
const jwt = require('jsonwebtoken');
const firebaseAdminApp = require('firebase-admin/app');
const firebaseAdminAuth = require('firebase-admin/auth');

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

function stubGoogleToken(decodedToken) {
    const originalGetApps = Object.getOwnPropertyDescriptor(firebaseAdminApp, 'getApps');
    const originalGetAuth = Object.getOwnPropertyDescriptor(firebaseAdminAuth, 'getAuth');
    const originalFirebaseConfig = {
        FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID,
        FIREBASE_CLIENT_EMAIL: process.env.FIREBASE_CLIENT_EMAIL,
        FIREBASE_PRIVATE_KEY: process.env.FIREBASE_PRIVATE_KEY,
        JWT_SECRET: process.env.JWT_SECRET
    };
    const auth = {
        verifyIdToken: async (token, checkRevoked) => {
            assert.equal(token, 'firebase-id-token');
            assert.equal(checkRevoked, true);
            return decodedToken;
        }
    };

    process.env.FIREBASE_PROJECT_ID = 'farmchain-test';
    process.env.FIREBASE_CLIENT_EMAIL = 'firebase-test@example.test';
    process.env.FIREBASE_PRIVATE_KEY = 'test-private-key';
    process.env.JWT_SECRET = 'test-jwt-secret-that-is-long-enough-for-tests';
    Object.defineProperty(firebaseAdminApp, 'getApps', {
        configurable: true,
        value: () => [{ name: 'farmchain-assist' }]
    });
    Object.defineProperty(firebaseAdminAuth, 'getAuth', {
        configurable: true,
        value: () => auth
    });

    return () => {
        Object.defineProperty(firebaseAdminApp, 'getApps', originalGetApps);
        Object.defineProperty(firebaseAdminAuth, 'getAuth', originalGetAuth);
        for (const [key, value] of Object.entries(originalFirebaseConfig)) {
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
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

test('Google first-time registration requires a role, creates both profile types, and issues role JWTs', async () => {
    const originalFindUnique = prisma.user.findUnique;
    const originalFindMany = prisma.user.findMany;
    const originalTransaction = prisma.$transaction;
    const originalFarmerCreate = prisma.farmerProfile.create;
    const originalBuyerCreate = prisma.buyerProfile.create;
    const profileCreates = { farmer: [], buyer: [] };
    const createdUsers = [];
    const googleToken = {
        uid: 'google-uid-farmer',
        email: 'new@example.com',
        email_verified: true,
        name: 'New User',
        firebase: { sign_in_provider: 'google.com' }
    };
    const restoreFirebase = stubGoogleToken(googleToken);

    prisma.user.findUnique = async () => null;
    prisma.user.findMany = async () => [];
    prisma.farmerProfile.create = async ({ data }) => profileCreates.farmer.push(data);
    prisma.buyerProfile.create = async ({ data }) => profileCreates.buyer.push(data);
    prisma.$transaction = async (callback) => callback({
        user: {
            create: async ({ data }) => {
                const user = { id: `google-user-${createdUsers.length + 1}`, ...data };
                createdUsers.push(user);
                return user;
            }
        },
        farmerProfile: { create: prisma.farmerProfile.create },
        buyerProfile: { create: prisma.buyerProfile.create }
    });

    try {
        const roleRequiredRes = createMockRes();
        await authController.googleLogin({ body: { idToken: 'firebase-id-token' } }, roleRequiredRes);
        assert.equal(roleRequiredRes.statusCode, 409);
        assert.equal(roleRequiredRes.body.code, 'ROLE_REQUIRED');
        assert.equal(createdUsers.length, 0);

        for (const role of ['FARMER', 'BUYER']) {
            googleToken.uid = `google-uid-${role.toLowerCase()}`;
            const res = createMockRes();
            await authController.googleLogin({ body: { idToken: 'firebase-id-token', role } }, res);

            assert.equal(res.statusCode, 200);
            assert.equal(res.body.role, role);
            assert.equal(jwt.verify(res.body.token, process.env.JWT_SECRET).role, role);
            assert.equal(createdUsers.at(-1).email, 'new@example.com');
            assert.equal(createdUsers.at(-1).phone, null);
            assert.equal(createdUsers.at(-1).passwordHash, null);
        }
        assert.deepEqual(profileCreates.farmer, [{ userId: 'google-user-1' }]);
        assert.deepEqual(profileCreates.buyer, [{ userId: 'google-user-2' }]);
    } finally {
        restoreFirebase();
        prisma.user.findUnique = originalFindUnique;
        prisma.user.findMany = originalFindMany;
        prisma.$transaction = originalTransaction;
        prisma.farmerProfile.create = originalFarmerCreate;
        prisma.buyerProfile.create = originalBuyerCreate;
    }
});

test('Google login safely links a verified matching email to its existing account and keeps its database role', async () => {
    const originalFindUnique = prisma.user.findUnique;
    const originalFindMany = prisma.user.findMany;
    const originalUpdate = prisma.user.update;
    const originalTransaction = prisma.$transaction;
    const originalCompare = bcrypt.compare;
    const existingUser = {
        id: 'existing-buyer',
        email: 'existing@example.com',
        role: 'BUYER',
        firebaseUid: null,
        phone: '9876543210',
        passwordHash: 'stored-hash'
    };
    let updateData;
    let compareArgs;
    let linkedUser = null;
    const restoreFirebase = stubGoogleToken({
        uid: 'verified-google-uid',
        email: 'EXISTING@example.com',
        email_verified: true,
        firebase: { sign_in_provider: 'google.com' }
    });

    prisma.user.findUnique = async () => linkedUser;
    prisma.user.findMany = async ({ where }) => {
        assert.equal(where.email.equals, 'existing@example.com');
        return [existingUser];
    };
    prisma.user.update = async ({ data }) => {
        updateData = data;
        linkedUser = { ...existingUser, ...data };
        return linkedUser;
    };
    bcrypt.compare = async (password, passwordHash) => {
        compareArgs = [password, passwordHash];
        return password === 'CorrectPassword123';
    };
    prisma.$transaction = async () => {
        throw new Error('Existing accounts must not be recreated');
    };

    try {
        const unverifiedAccountRes = createMockRes();
        await authController.googleLogin({
            body: { idToken: 'firebase-id-token', role: 'FARMER' }
        }, unverifiedAccountRes);
        assert.equal(unverifiedAccountRes.statusCode, 409);
        assert.equal(unverifiedAccountRes.body.code, 'ACCOUNT_LINK_REQUIRED');
        assert.equal(updateData, undefined);

        const incorrectCredentialsRes = createMockRes();
        await authController.googleLogin({
            body: {
                idToken: 'firebase-id-token',
                phone: existingUser.phone,
                password: 'WrongPassword'
            }
        }, incorrectCredentialsRes);
        assert.equal(incorrectCredentialsRes.statusCode, 401);
        assert.equal(incorrectCredentialsRes.body.code, 'ACCOUNT_LINK_VERIFICATION_FAILED');
        assert.equal(updateData, undefined);

        const res = createMockRes();
        await authController.googleLogin({
            body: {
                idToken: 'firebase-id-token',
                role: 'FARMER',
                phone: existingUser.phone,
                password: 'CorrectPassword123'
            }
        }, res);

        assert.equal(res.statusCode, 200);
        assert.equal(res.body.role, 'BUYER');
        assert.equal(jwt.verify(res.body.token, process.env.JWT_SECRET).userId, existingUser.id);
        assert.deepEqual(compareArgs, ['CorrectPassword123', existingUser.passwordHash]);
        assert.deepEqual(updateData, { firebaseUid: 'verified-google-uid' });

        const returningUserRes = createMockRes();
        await authController.googleLogin({ body: { idToken: 'firebase-id-token' } }, returningUserRes);
        assert.equal(returningUserRes.statusCode, 200);
        assert.equal(returningUserRes.body.role, 'BUYER');
        assert.equal(jwt.verify(returningUserRes.body.token, process.env.JWT_SECRET).userId, existingUser.id);
    } finally {
        restoreFirebase();
        prisma.user.findUnique = originalFindUnique;
        prisma.user.findMany = originalFindMany;
        prisma.user.update = originalUpdate;
        prisma.$transaction = originalTransaction;
        bcrypt.compare = originalCompare;
    }
});

test('Google login refuses unverified email ownership and duplicate email matches', async () => {
    const originalFindUnique = prisma.user.findUnique;
    const originalFindMany = prisma.user.findMany;
    const originalUpdate = prisma.user.update;
    const restoreFirebase = stubGoogleToken({
        uid: 'unverified-google-uid',
        email: 'existing@example.com',
        email_verified: false,
        firebase: { sign_in_provider: 'google.com' }
    });
    let lookupCalled = false;
    prisma.user.findUnique = async () => {
        lookupCalled = true;
        return null;
    };
    prisma.user.findMany = async () => [{ id: 'one' }, { id: 'two' }];

    try {
        const unverifiedRes = createMockRes();
        await authController.googleLogin({ body: { idToken: 'firebase-id-token' } }, unverifiedRes);
        assert.equal(unverifiedRes.statusCode, 401);
        assert.equal(lookupCalled, false);

        Object.defineProperty(firebaseAdminAuth, 'getAuth', {
            configurable: true,
            value: () => ({
            verifyIdToken: async () => ({
                uid: 'verified-google-uid',
                email: 'existing@example.com',
                email_verified: true,
                firebase: { sign_in_provider: 'google.com' }
            })
            })
        });
        const duplicateRes = createMockRes();
        await authController.googleLogin({ body: { idToken: 'firebase-id-token' } }, duplicateRes);
        assert.equal(duplicateRes.statusCode, 409);
        assert.equal(duplicateRes.body.code, 'DUPLICATE_EMAIL');
    } finally {
        restoreFirebase();
        prisma.user.findUnique = originalFindUnique;
        prisma.user.findMany = originalFindMany;
        prisma.user.update = originalUpdate;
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

test('phone/password login keeps issuing the existing role-bearing JWT session', async () => {
    const originalFindUnique = prisma.user.findUnique;
    const originalCompare = bcrypt.compare;
    const originalJwtSecret = process.env.JWT_SECRET;
    const user = {
        id: 'existing-farmer',
        role: 'FARMER',
        phone: '9876543210',
        passwordHash: 'stored-hash'
    };
    prisma.user.findUnique = async ({ where }) => {
        assert.equal(where.phone, '9876543210');
        return user;
    };
    bcrypt.compare = async (password, passwordHash) => (
        password === 'ExistingPassword123' && passwordHash === user.passwordHash
    );
    process.env.JWT_SECRET = 'test-jwt-secret-that-is-long-enough-for-tests';

    try {
        const res = createMockRes();
        await authController.login({
            body: { phone: user.phone, password: 'ExistingPassword123' }
        }, res);

        assert.equal(res.statusCode, 200);
        assert.equal(res.body.role, 'FARMER');
        assert.equal(jwt.verify(res.body.token, process.env.JWT_SECRET).userId, user.id);
    } finally {
        prisma.user.findUnique = originalFindUnique;
        bcrypt.compare = originalCompare;
        if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = originalJwtSecret;
    }
});
