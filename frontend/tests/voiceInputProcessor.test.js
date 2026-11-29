import test from 'node:test';
import assert from 'node:assert/strict';
import {
    getRecognitionLanguage,
    mergeRecognitionResults,
    parseSpokenPhoneNumber,
    normalizeToDigits,
    formatDigitsForReadback,
    prepareSpokenName,
    validatePersonName,
    validateLocationText,
    validateCropText,
    prepareSpokenPassword,
    validateSpokenPassword
} from '../src/utils/voiceInputProcessor.js';

test('getRecognitionLanguage maps en, kn, and hi to Indian BCP-47 locales', () => {
    assert.equal(getRecognitionLanguage('en'), 'en-IN');
    assert.equal(getRecognitionLanguage('kn'), 'kn-IN');
    assert.equal(getRecognitionLanguage('hi'), 'hi-IN');
    assert.equal(getRecognitionLanguage('kn-IN'), 'kn-IN');
    assert.equal(getRecognitionLanguage('hi-IN'), 'hi-IN');
});

test('mergeRecognitionResults deduplicates repeated continuous final emissions and keeps interim', () => {
    const mockResults = [
        Object.assign([{ transcript: 'Ramesh' }], { isFinal: true }),
        Object.assign([{ transcript: 'Ramesh' }], { isFinal: true }),
        Object.assign([{ transcript: 'Ramesh Gowda' }], { isFinal: true }),
        Object.assign([{ transcript: 'Mandya' }], { isFinal: false })
    ];
    const merged = mergeRecognitionResults(mockResults);
    assert.equal(merged.final, 'Ramesh Gowda');
    assert.equal(merged.interim, 'Mandya');
    assert.equal(merged.combined, 'Ramesh Gowda Mandya');
});

test('parseSpokenPhoneNumber handles English digit-by-digit, natural compounds, multipliers, and formatting', () => {
    const digitByDigit = parseSpokenPhoneNumber('Nine, eight, four, five, zero, one, two, three, four, five.');
    assert.equal(digitByDigit.isValid, true);
    assert.equal(digitByDigit.normalizedPhone, '9845012345');

    const natural = parseSpokenPhoneNumber('My mobile number is +91 ninety eight forty five zero, double one two three four please');
    assert.equal(natural.isValid, true);
    assert.equal(natural.normalizedPhone, '9845011234');
    assert.equal(natural.prefixStripped, '+91');

    const tripleZero = parseSpokenPhoneNumber('nine eight four five triple zero one two three');
    assert.equal(tripleZero.isValid, true);
    assert.equal(tripleZero.normalizedPhone, '9845000123');
});

test('parseSpokenPhoneNumber handles Kannada digit-by-digit, colloquial variants, natural numbers, and Kannada numerals', () => {
    const knDigits = parseSpokenPhoneNumber('ಒಂಬತ್ತು ಎಂಟು ನಾಲ್ಕು ಐದು ಸೊನ್ನೆ ಒಂದು ಎರಡು ಮೂರು ನಾಲ್ಕು ಐದು');
    assert.equal(knDigits.isValid, true);
    assert.equal(knDigits.normalizedPhone, '9845012345');

    const knNative = parseSpokenPhoneNumber('ನನ್ನ ಮೊಬೈಲ್ ಸಂಖ್ಯೆ ೯೮೪೫೦-೧೨೩೪೫');
    assert.equal(knNative.isValid, true);
    assert.equal(knNative.normalizedPhone, '9845012345');

    const knNatural = parseSpokenPhoneNumber('ತೊಂಬತ್ತೆಂಟು ನಲವತ್ತೈದು ಸೊನ್ನೆ ಹನ್ನೆರಡು ಮೂವತ್ತನಾಲ್ಕು ಐದು');
    assert.equal(knNatural.isValid, true);
    assert.equal(knNatural.normalizedPhone, '9845012345');

    const knMultiplier = parseSpokenPhoneNumber('ಡಬಲ್ ಒಂಬತ್ತು ಎಂಟು ನಾಲ್ಕು ಐದು ಸೊನ್ನೆ ಒಂದು ಎರಡು ಮೂರು ನಾಲ್ಕು');
    assert.equal(knMultiplier.isValid, true);
    assert.equal(knMultiplier.normalizedPhone, '9984501234');
});

test('parseSpokenPhoneNumber handles Hindi digit-by-digit, natural numbers, multipliers, and Devanagari numerals', () => {
    const hiDigits = parseSpokenPhoneNumber('नौ आठ चार पांच शून्य एक दो तीन चार पांच।');
    assert.equal(hiDigits.isValid, true);
    assert.equal(hiDigits.normalizedPhone, '9845012345');

    const hiNatural = parseSpokenPhoneNumber('मेरा मोबाइल नंबर अठानवे पैंतालीस शून्य बारह चौंतीस पांच है');
    assert.equal(hiNatural.isValid, true);
    assert.equal(hiNatural.normalizedPhone, '9845012345');

    const hiNativeDigits = parseSpokenPhoneNumber('९८४५० १२३४५');
    assert.equal(hiNativeDigits.isValid, true);
    assert.equal(hiNativeDigits.normalizedPhone, '9845012345');

    const hiMultiplier = parseSpokenPhoneNumber('डबल नौ आठ चार पांच शून्य एक दो तीन चार');
    assert.equal(hiMultiplier.isValid, true);
    assert.equal(hiMultiplier.normalizedPhone, '9984501234');
});

test('parseSpokenPhoneNumber never guesses missing, overlong, unclear, or non-Indian prefixes', () => {
    const shortNum = parseSpokenPhoneNumber('nine eight four five zero one two three four');
    assert.equal(shortNum.isValid, false);
    assert.equal(shortNum.reason, 'incomplete');
    assert.equal(shortNum.normalizedPhone, '');
    assert.equal(normalizeToDigits('nine eight four five zero one two three four'), '984501234');

    // 11 digits starting with 91 must NOT be guessed by slicing last 10 digits
    const overlong91 = parseSpokenPhoneNumber('91887654321');
    assert.equal(overlong91.isValid, false);
    assert.equal(overlong91.reason, 'too_many_digits');

    const badPrefix = parseSpokenPhoneNumber('5432109876');
    assert.equal(badPrefix.isValid, false);
    assert.equal(badPrefix.reason, 'invalid_prefix');

    const noisySpeech = parseSpokenPhoneNumber('98450 noise 12345');
    assert.equal(noisySpeech.isValid, false);
    assert.equal(noisySpeech.reason, 'unclear_speech');
    assert.deepEqual(noisySpeech.unclearTokens, ['noise']);
});

test('Name normalization preserves exact spelling & script across en, kn, hi without silent edits', () => {
    const enName = prepareSpokenName('  Ramesh   Gowda. ');
    assert.equal(enName.preserved, 'Ramesh Gowda');
    assert.equal(enName.suggestedName, null);

    const knName = prepareSpokenName('ರಮೇಶ್ ಗೌಡ.');
    assert.equal(knName.preserved, 'ರಮೇಶ್ ಗೌಡ');
    assert.equal(validatePersonName(knName.preserved).isValid, true);

    const hiIntro = prepareSpokenName('मेरा नाम रमेश गौड़ा है।');
    assert.equal(hiIntro.preserved, 'मेरा नाम रमेश गौड़ा है');
    assert.equal(hiIntro.suggestedName, 'रमेश गौड़ा');

    assert.equal(validatePersonName('Ramesh 123').isValid, false);
    assert.equal(validatePersonName('A').isValid, false);
});

test('Location, crop validation, and digit-by-digit TTS readback formatting', () => {
    assert.equal(validateLocationText('ಮಂಡ್ಯ, ಕರ್ನಾಟಕ.').isValid, true);
    assert.equal(validateCropText('ಗೋಧಿ.').cleaned, 'ಗೋಧಿ');
    assert.equal(formatDigitsForReadback('9845012345'), '9 8 4 5 0, 1 2 3 4 5');
});

test('Regional accents and varying speaking speeds for phone numbers in en, kn, and hi', () => {
    // Fast English natural compounds + quadruple multiplier (98 45 0 1111 2 -> 9845011112)
    const enFast = parseSpokenPhoneNumber('ninety eight forty five zero quadruple one two');
    assert.equal(enFast.isValid, true);
    assert.equal(enFast.normalizedPhone, '9845011112');

    // Regional Kannada short & relaxed spoken variants (ತೊಂಬತೆಂಟು ನಲ್ವತೈದು ಶೂನ್ಯ ಒಂದು ಎರಡ್ ಮೂರ್ ನಾಕು ಐದು)
    const knRegional = parseSpokenPhoneNumber('ತೊಂಬತೆಂಟು ನಲ್ವತೈದು ಶೂನ್ಯ ಒಂದು ಎರಡ್ ಮೂರ್ ನಾಕು ಐದು');
    assert.equal(knRegional.isValid, true);
    assert.equal(knRegional.normalizedPhone, '9845012345');

    // Regional Hindi accents (नव आठ चार पांच सिफ़र एक दो तीन छ पांच -> 9845012365, and पच्चासी / उन्नासी)
    const hiAccent = parseSpokenPhoneNumber('नव आठ चार पांच सिफ़र एक दो तीन छ पांच');
    assert.equal(hiAccent.isValid, true);
    assert.equal(hiAccent.normalizedPhone, '9845012365');

    const hiCompoundVariant = parseSpokenPhoneNumber('निन्यान्वे पच्चासी उनचास उन्नासी बयासी');
    assert.equal(hiCompoundVariant.isValid, true);
    assert.equal(hiCompoundVariant.normalizedPhone, '9985497982');
});

test('prepareSpokenPassword & validateSpokenPassword preserve exact letters, numbers & special chars and reject unclear speech', () => {
    const enPass = prepareSpokenPassword('  FarmAssist@2026! ');
    assert.equal(enPass.isValid, true);
    assert.equal(enPass.preserved, 'FarmAssist@2026!');

    // Words like "at" or uppercase letters must NOT be altered automatically
    const literalWordPass = prepareSpokenPassword('atHome#98_Pass');
    assert.equal(literalWordPass.isValid, true);
    assert.equal(literalWordPass.preserved, 'atHome#98_Pass');

    // Multilingual script + numbers + special characters preserved verbatim
    const knPass = prepareSpokenPassword('ರಮೇಶ್@123!');
    assert.equal(knPass.isValid, true);
    assert.equal(knPass.preserved, 'ರಮೇಶ್@123!');

    const hiPass = prepareSpokenPassword('रमेश#987$');
    assert.equal(hiPass.isValid, true);
    assert.equal(hiPass.preserved, 'रमेश#987$');

    // Unclear / censored speech artifacts must never be guessed
    const unclear = prepareSpokenPassword('Farm***2026');
    assert.equal(unclear.isValid, false);
    assert.equal(unclear.hasUnclearArtifacts, true);

    assert.equal(validateSpokenPassword('[unclear]').isValid, false);
    assert.equal(validateSpokenPassword('\uFFFDabc').isValid, false);
    assert.equal(validateSpokenPassword('').isValid, false);
});
