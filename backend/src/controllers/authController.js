const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const prisma = require('../config/db');

const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;
const SUPPORTED_LANGUAGES = new Set(['en', 'kn', 'hi']);
const VALID_ROLES = new Set(['FARMER', 'BUYER']);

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

        const token = jwt.sign(
            { userId: user.id, role: user.role },
            process.env.JWT_SECRET || 'fallback_secret',
            { expiresIn: '1d' }
        );

        res.json({ message: 'Login successful', token, role: user.role });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};
