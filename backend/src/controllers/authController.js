const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const prisma = require('../config/db');
const firebaseAdminApp = require('firebase-admin/app');
const firebaseAdminAuth = require('firebase-admin/auth');

const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;
const SUPPORTED_LANGUAGES = new Set(['en', 'kn', 'hi']);
const VALID_ROLES = new Set(['FARMER', 'BUYER']);
const FIREBASE_ADMIN_APP_NAME = 'farmchain-assist';

function getFirebaseAdminAuth() {
    const projectId = process.env.FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

    if (
        !projectId ||
        projectId === 'your-firebase-project-id' ||
        !clientEmail ||
        clientEmail.includes('your-firebase-project-id') ||
        !privateKey ||
        privateKey.includes('replace-with-service-account-private-key')
    ) {
        const error = new Error('Firebase Admin credentials are not configured');
        error.code = 'FIREBASE_CONFIG_MISSING';
        throw error;
    }

    const app = firebaseAdminApp.getApps().find((item) => item.name === FIREBASE_ADMIN_APP_NAME)
        || firebaseAdminApp.initializeApp({
            credential: firebaseAdminApp.cert({ projectId, clientEmail, privateKey })
        }, FIREBASE_ADMIN_APP_NAME);

    return firebaseAdminAuth.getAuth(app);
}

function issueAppToken(user) {
    return jwt.sign(
        { userId: user.id, role: user.role },
        process.env.JWT_SECRET || 'fallback_secret',
        { expiresIn: '1d' }
    );
}

function sendGoogleSession(res, user) {
    return res.json({
        message: 'Login successful',
        token: issueAppToken(user),
        role: user.role
    });
}

function sanitizePersonName(rawName) {
    return String(rawName || '')
        .replace(/\s+/g, ' ')
        .trim();
}

function normalizePhoneInput(rawPhone) {
    const cleaned = String(rawPhone || '').replace(/[\s\-()+]/g, '');
    if (cleaned.length === 12 && cleaned.startsWith('91') && INDIAN_MOBILE_REGEX.test(cleaned.slice(2))) {
        return cleaned.slice(2);
    }
    if (cleaned.length === 11 && cleaned.startsWith('0') && INDIAN_MOBILE_REGEX.test(cleaned.slice(1))) {
        return cleaned.slice(1);
    }
    return cleaned;
}

exports.register = async (req, res) => {
    try {
        const { name, phone, password, role, language, location } = req.body;

        const cleanName = sanitizePersonName(name);
        const cleanPhone = normalizePhoneInput(phone);
        const normalizedRole = String(role || '').trim().toUpperCase();
        const normalizedLang = SUPPORTED_LANGUAGES.has(language) ? language : 'en';
        const cleanLocation = typeof location === 'string'
            ? location.replace(/\s+/g, ' ').trim()
            : '';

        if (!cleanName || !cleanPhone || !password || !normalizedRole) {
            return res.status(400).json({ message: 'Missing required fields' });
        }

        if (cleanName.length < 2 || /\d/.test(cleanName) || !/\p{L}/u.test(cleanName)) {
            return res.status(400).json({ message: 'Please provide a valid name using letters only (at least 2 characters).' });
        }

        if (!INDIAN_MOBILE_REGEX.test(cleanPhone)) {
            return res.status(400).json({ message: 'Please provide a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.' });
        }

        if (!VALID_ROLES.has(normalizedRole)) {
            return res.status(400).json({ message: 'Invalid user role' });
        }

        const existingUser = await prisma.user.findUnique({ where: { phone: cleanPhone } });
        if (existingUser) {
            return res.status(400).json({ message: 'User already exists with this phone number' });
        }

        const passwordHash = await bcrypt.hash(password, 10);

        const user = await prisma.$transaction(async (tx) => {
            const createdUser = await tx.user.create({
                data: {
                    name: cleanName,
                    phone: cleanPhone,
                    passwordHash,
                    role: normalizedRole,
                    language: normalizedLang
                }
            });

            if (normalizedRole === 'FARMER') {
                await tx.farmerProfile.create({
                    data: {
                        userId: createdUser.id,
                        farmLocation: cleanLocation || null
                    }
                });
            } else if (normalizedRole === 'BUYER') {
                await tx.buyerProfile.create({
                    data: {
                        userId: createdUser.id,
                        location: cleanLocation || null
                    }
                });
            }

            return createdUser;
        });

        res.status(201).json({
            message: 'User registered successfully',
            userId: user.id,
            user: {
                id: user.id,
                name: user.name,
                phone: user.phone,
                role: user.role,
                language: user.language,
                location: cleanLocation || null
            }
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.login = async (req, res) => {
    try {
        const { phone, password } = req.body;
        const cleanPhone = normalizePhoneInput(phone);

        if (!cleanPhone || !password) {
            return res.status(400).json({ message: 'Missing phone or password' });
        }

        const user = await prisma.user.findUnique({ where: { phone: cleanPhone } });
        if (!user) {
            return res.status(401).json({ message: 'Invalid credentials' });
        }

        const isMatch = await bcrypt.compare(password, user.passwordHash);
        if (!isMatch) {
            return res.status(401).json({ message: 'Invalid credentials' });
        }

        const token = issueAppToken(user);

        res.json({ message: 'Login successful', token, role: user.role });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.googleLogin = async (req, res) => {
    const { idToken, role, language, phone, password } = req.body;

    if (typeof idToken !== 'string' || !idToken.trim()) {
        return res.status(400).json({ message: 'Firebase ID token is required' });
    }

    let auth;
    try {
        auth = getFirebaseAdminAuth();
    } catch (error) {
        if (error.code === 'FIREBASE_CONFIG_MISSING') {
            return res.status(503).json({ message: 'Google sign-in is not configured on the server' });
        }
        console.error('Firebase Admin initialization failed:', error);
        return res.status(503).json({ message: 'Google sign-in is temporarily unavailable' });
    }

    let decodedToken;
    try {
        decodedToken = await auth.verifyIdToken(idToken, true);
    } catch {
        return res.status(401).json({ message: 'Google sign-in token is invalid or expired' });
    }

    const email = typeof decodedToken.email === 'string' ? decodedToken.email.trim().toLowerCase() : '';
    if (
        decodedToken.firebase?.sign_in_provider !== 'google.com' ||
        decodedToken.email_verified !== true ||
        !decodedToken.uid ||
        !email
    ) {
        return res.status(401).json({ message: 'A verified Google account is required' });
    }

    try {
        let user = await prisma.user.findUnique({ where: { firebaseUid: decodedToken.uid } });
        if (user) {
            return sendGoogleSession(res, user);
        }

        const matchingUsers = await prisma.user.findMany({
            where: { email: { equals: email, mode: 'insensitive' } }
        });

        if (matchingUsers.length > 1) {
            return res.status(409).json({
                code: 'DUPLICATE_EMAIL',
                message: 'More than one account uses this email. Contact support before linking Google sign-in.'
            });
        }

        if (matchingUsers.length === 1) {
            user = matchingUsers[0];
            if (user.firebaseUid && user.firebaseUid !== decodedToken.uid) {
                return res.status(409).json({
                    code: 'ACCOUNT_ALREADY_LINKED',
                    message: 'This account is already linked to a different Google account.'
                });
            }

            const cleanPhone = normalizePhoneInput(phone);
            if (!cleanPhone || !password) {
                return res.status(409).json({
                    code: 'ACCOUNT_LINK_REQUIRED',
                    message: 'Verify the existing account with its phone number and password before linking Google sign-in.'
                });
            }
            const passwordMatches = user.phone === cleanPhone &&
                user.passwordHash &&
                await bcrypt.compare(password, user.passwordHash);
            if (!passwordMatches) {
                return res.status(401).json({
                    code: 'ACCOUNT_LINK_VERIFICATION_FAILED',
                    message: 'The existing account phone number or password is incorrect.'
                });
            }

            user = await prisma.user.update({
                where: { id: user.id },
                data: { firebaseUid: decodedToken.uid }
            });
            return sendGoogleSession(res, user);
        }

        const normalizedRole = String(role || '').trim().toUpperCase();
        if (!normalizedRole) {
            return res.status(409).json({
                code: 'ROLE_REQUIRED',
                message: 'Choose Farmer or Buyer to finish creating your account.'
            });
        }
        if (!VALID_ROLES.has(normalizedRole)) {
            return res.status(400).json({ message: 'Invalid user role' });
        }

        const name = sanitizePersonName(decodedToken.name) || email.split('@')[0];
        const normalizedLang = SUPPORTED_LANGUAGES.has(language) ? language : 'en';
        user = await prisma.$transaction(async (tx) => {
            const createdUser = await tx.user.create({
                data: {
                    name,
                    phone: null,
                    email,
                    passwordHash: null,
                    firebaseUid: decodedToken.uid,
                    role: normalizedRole,
                    language: normalizedLang
                }
            });

            if (normalizedRole === 'FARMER') {
                await tx.farmerProfile.create({ data: { userId: createdUser.id } });
            } else {
                await tx.buyerProfile.create({ data: { userId: createdUser.id } });
            }

            return createdUser;
        });

        return sendGoogleSession(res, user);
    } catch (error) {
        if (error.code === 'P2002') {
            return res.status(409).json({
                code: 'ACCOUNT_CONFLICT',
                message: 'An account conflict occurred. Sign in with your existing account or contact support.'
            });
        }
        console.error('Google sign-in failed:', error);
        return res.status(500).json({ message: 'Unable to complete Google sign-in' });
    }
};
