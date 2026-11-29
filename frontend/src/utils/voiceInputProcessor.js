// Pure speech normalization, deduplication, and field validation utilities.
// Deliberately decoupled from DOM / Web Speech API / database calls.

export function getRecognitionLanguage(lang) {
    if (!lang) return 'en-IN';
    const normalized = String(lang).trim().toLowerCase();
    if (normalized === 'kn' || normalized === 'kn-in') return 'kn-IN';
    if (normalized === 'hi' || normalized === 'hi-in') return 'hi-IN';
    return 'en-IN';
}

/**
 * Rebuilds clean final + interim transcripts from a Web Speech API
 * SpeechRecognitionResultList (or compatible array) while eliminating
 * progressive duplicate emissions seen on Chrome Android continuous mode.
 */
export function mergeRecognitionResults(results) {
    if (!results || typeof results.length !== 'number') {
        return { final: '', interim: '', combined: '' };
    }

    const finalChunks = [];
    const interimChunks = [];

    for (let i = 0; i < results.length; i += 1) {
        const result = results[i];
        const rawText = result?.[0]?.transcript;
        if (typeof rawText !== 'string') continue;
        const text = rawText.trim().replace(/\s+/g, ' ');
        if (!text) continue;

        if (result.isFinal) {
            const currentJoined = finalChunks.join(' ').trim();
            const prevChunk = finalChunks[finalChunks.length - 1];

            // Skip exact duplicate final emission from mobile Web Speech engines
            if (prevChunk && prevChunk.toLowerCase() === text.toLowerCase()) {
                continue;
            }
            // If engine re-emitted accumulated prefix + new suffix inside one final item
            if (currentJoined && text.toLowerCase().startsWith(currentJoined.toLowerCase() + ' ')) {
                const suffix = text.slice(currentJoined.length).trim();
                if (suffix) finalChunks.push(suffix);
                continue;
            }
            if (currentJoined && text.toLowerCase() === currentJoined.toLowerCase()) {
                continue;
            }
            finalChunks.push(text);
        } else {
            interimChunks.push(text);
        }
    }

    const finalText = finalChunks.join(' ').trim();
    const interimText = interimChunks.join(' ').trim();
    const combined = [finalText, interimText].filter(Boolean).join(' ').trim();

    return { final: finalText, interim: interimText, combined };
}

const SINGLE_DIGIT_WORDS = {
    // English
    zero: '0', oh: '0', o: '0', nought: '0', naught: '0',
    one: '1', two: '2', three: '3', four: '4', five: '5',
    six: '6', seven: '7', eight: '8', nine: '9',
    // Hindi (Devanagari)
    'शून्य': '0', 'सिफर': '0', 'सिफ़र': '0', 'ज़िरो': '0', 'जीरो': '0', 'ज़ीरो': '0', 'जिरो': '0',
    'एक': '1', 'दो': '2', 'तीन': '3', 'चार': '4',
    'पांच': '5', 'पाँच': '5', 'छह': '6', 'छः': '6', 'छे': '6', 'छै': '6', 'छ': '6',
    'सात': '7', 'आठ': '8', 'नौ': '9', 'नव': '9',
    // Hindi (Romanized fallback)
    shunya: '0', ek: '1', do: '2', teen: '3', char: '4', chaar: '4',
    paanch: '5', panch: '5', chhah: '6', chhe: '6', saat: '7', aath: '8', nau: '9',
    // Kannada (Script + spoken colloquial variants)
    'ಸೊನ್ನೆ': '0', 'ಶೂನ್ಯ': '0', 'ಜೀರೋ': '0', 'ಜಿರೋ': '0', 'ಜಿರೊ': '0',
    'ಒಂದು': '1', 'ಒಂದ್': '1', 'ವಂದು': '1',
    'ಎರಡು': '2', 'ಎರಡ್': '2', 'ಯರಡು': '2',
    'ಮೂರು': '3', 'ಮೂರ್': '3',
    'ನಾಲ್ಕು': '4', 'ನಾಲ್ಕ್': '4', 'ನಾಕು': '4', 'ನಾಕ್': '4',
    'ಐದು': '5', 'ಐದ್': '5',
    'ಆರು': '6', 'ಆರ್': '6',
    'ಏಳು': '7', 'ಏಳ್': '7', 'ಯೇಳು': '7',
    'ಎಂಟು': '8', 'ಎಂಟ್': '8', 'ಯೆಂಟು': '8',
    'ಒಂಬತ್ತು': '9', 'ಒಂಬತ್': '9', 'ವೊಂಬತ್ತು': '9',
    // Kannada (Romanized fallback)
    sonne: '0', ondu: '1', eradu: '2', mooru: '3', muru: '3',
    naalku: '4', nalku: '4', aidu: '5', aaru: '6', aru: '6',
    elu: '7', yelu: '7', entu: '8', yentu: '8', ombattu: '9', ombhattu: '9'
};

const EN_TEENS = {
    ten: '10', eleven: '11', twelve: '12', thirteen: '13', fourteen: '14',
    fifteen: '15', sixteen: '16', seventeen: '17', eighteen: '18', nineteen: '19'
};

const EN_TENS = {
    twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50,
    sixty: 60, seventy: 70, eighty: 80, ninety: 90
};

const EN_ONES_VAL = {
    one: 1, two: 2, three: 3, four: 4, five: 5,
    six: 6, seven: 7, eight: 8, nine: 9
};

const COMPOUND_TWO_DIGIT_WORDS = {
    ...EN_TEENS,
    // Hindi 10-99
    'दस': '10', 'ग्यारह': '11', 'बारह': '12', 'तेरह': '13', 'चौदह': '14',
    'पंद्रह': '15', 'पन्द्रह': '15', 'सोलह': '16', 'सत्रह': '17', 'अठारह': '18', 'उन्नीस': '19',
    'बीस': '20', 'इक्कीस': '21', 'बाईस': '22', 'तेईस': '23', 'चौबीस': '24',
    'पच्चीस': '25', 'छब्बीस': '26', 'सत्ताईस': '27', 'अट्ठाईस': '28', 'अठाईस': '28', 'उनतीस': '29',
    'तीस': '30', 'इकतीस': '31', 'बत्तीस': '32', 'तैंतीस': '33', 'चौंतीस': '34',
    'पैंतीस': '35', 'छत्तीस': '36', 'सैंतीस': '37', 'अड़तीस': '38', 'उनतालीस': '39',
    'चालीस': '40', 'इकतालीस': '41', 'बयालीस': '42', 'तैंतालीस': '43', 'चौवालीस': '44',
    'पैंतालीस': '45', 'पैतालीस': '45', 'छियालीस': '46', 'सैंतालीस': '47', 'अड़तालीस': '48', 'उनचास': '49',
    'पचास': '50', 'इक्यावन': '51', 'बावन': '52', 'तिरेपन': '53', 'तिरपन': '53', 'चौवन': '54',
    'पचपन': '55', 'छप्पन': '56', 'सत्तावन': '57', 'अट्ठावन': '58', 'अठावन': '58', 'उनसठ': '59',
    'साठ': '60', 'इकसठ': '61', 'बासठ': '62', 'तिरेसठ': '63', 'तिरसठ': '63', 'चौंसठ': '64', 'चौसठ': '64',
    'पैंसठ': '65', 'छियासठ': '66', 'सड़सठ': '67', 'अड़सठ': '68', 'उनहत्तर': '69',
    'सत्तर': '70', 'इकहत्तर': '71', 'बहत्तर': '72', 'तिहत्तर': '73', 'चौहत्तर': '74',
    'पचहत्तर': '75', 'छिहत्तर': '76', 'सतहत्तर': '77', 'अठहत्तर': '78', 'उनासी': '79', 'उन्यासी': '79', 'उन्नासी': '79',
    'अस्सी': '80', 'इक्यासी': '81', 'बयासी': '82', 'तिरासी': '83', 'चौरासी': '84',
    'पचासी': '85', 'पच्चासी': '85', 'छियासी': '86', 'सतासी': '87', 'अट्ठासी': '88', 'अठासी': '88', 'नवासी': '89',
    'नब्बे': '90', 'इक्यानवे': '91', 'बानवे': '92', 'बयानवे': '92', 'तिरानवे': '93', 'चौरानवे': '94',
    'पचानवे': '95', 'छियानवे': '96', 'सत्तानवे': '97', 'अट्ठानवे': '98', 'अठानवे': '98', 'निन्यानवे': '99', 'निन्यानबे': '99', 'निन्यान्वे': '99',
    // Kannada 10-99
    'ಹತ್ತು': '10', 'ಹನ್ನೊಂದು': '11', 'ಹನ್ನೆರಡು': '12', 'ಹದಿಮೂರು': '13', 'ಹದಿನಾಲ್ಕು': '14',
    'ಹದಿನೈದು': '15', 'ಹದಿನಾರು': '16', 'ಹದಿನೇಳು': '17', 'ಹದಿನೆಂಟು': '18', 'ಹತ್ತೊಂಬತ್ತು': '19',
    'ಇಪ್ಪತ್ತು': '20', 'ಇಪ್ಪತ್ತೊಂದು': '21', 'ಇಪ್ಪತ್ತೆರಡು': '22', 'ಇಪ್ಪತ್ತಮೂರು': '23', 'ಇಪ್ಪತ್ತನಾಲ್ಕು': '24',
    'ಇಪ್ಪತ್ತೈದು': '25', 'ಇಪ್ಪತ್ತಾರು': '26', 'ಇಪ್ಪತ್ತೇಳು': '27', 'ಇಪ್ಪತ್ತೆಂಟು': '28', 'ಇಪ್ಪತ್ತೊಂಬತ್ತು': '29',
    'ಮೂವತ್ತು': '30', 'ಮೂವತ್ತೊಂದು': '31', 'ಮೂವತ್ತೆರಡು': '32', 'ಮೂವತ್ತಮೂರು': '33', 'ಮೂವತ್ತನಾಲ್ಕು': '34',
    'ಮೂವತ್ತೈದು': '35', 'ಮೂವತ್ತಾರು': '36', 'ಮೂವತ್ತೇಳು': '37', 'ಮೂವತ್ತೆಂಟು': '38', 'ಮೂವತ್ತೊಂಬತ್ತು': '39',
    'ನಲವತ್ತು': '40', 'ನಲವತ್ತೊಂದು': '41', 'ನಲವತ್ತೆರಡು': '42', 'ನಲವತ್ತಮೂರು': '43', 'ನಲವತ್ತನಾಲ್ಕು': '44',
    'ನಲವತ್ತೈದು': '45', 'ನಲವತ್ತಾರು': '46', 'ನಲವತ್ತೇಳು': '47', 'ನಲವತ್ತೆಂಟು': '48', 'ನಲವತ್ತೊಂಬತ್ತು': '49',
    'ನಲ್ವತ್ತು': '40', 'ನಲ್ವತ್ತೈದು': '45',
    'ಐವತ್ತು': '50', 'ಐವತ್ತೊಂದು': '51', 'ಐವತ್ತೆರಡು': '52', 'ಐವತ್ತಮೂರು': '53', 'ಐವತ್ತನಾಲ್ಕು': '54',
    'ಐವತ್ತೈದು': '55', 'ಐವತ್ತಾರು': '56', 'ಐವತ್ತೇಳು': '57', 'ಐವತ್ತೆಂಟು': '58', 'ಐವತ್ತೊಂಬತ್ತು': '59',
    'ಅರವತ್ತು': '60', 'ಅರವತ್ತೊಂದು': '61', 'ಅರವತ್ತೆರಡು': '62', 'ಅರವತ್ತಮೂರು': '63', 'ಅರವತ್ತನಾಲ್ಕು': '64',
    'ಅರವತ್ತೈದು': '65', 'ಅರವತ್ತಾರು': '66', 'ಅರವತ್ತೇಳು': '67', 'ಅರವತ್ತೆಂಟು': '68', 'ಅರವತ್ತೊಂಬತ್ತು': '69',
    'ಎಪ್ಪತ್ತು': '70', 'ಎಪ್ಪತ್ತೊಂದು': '71', 'ಎಪ್ಪತ್ತೆರಡು': '72', 'ಎಪ್ಪತ್ತಮೂರು': '73', 'ಎಪ್ಪತ್ತನಾಲ್ಕು': '74',
    'ಎಪ್ಪತ್ತೈದು': '75', 'ಎಪ್ಪತ್ತಾರು': '76', 'ಎಪ್ಪತ್ತೇಳು': '77', 'ಎಪ್ಪತ್ತೆಂಟು': '78', 'ಎಪ್ಪತ್ತೊಂಬತ್ತು': '79',
    'ಎಂಬತ್ತು': '80', 'ಎಂಬತ್ತೊಂದು': '81', 'ಎಂಬತ್ತೆರಡು': '82', 'ಎಂಬತ್ತಮೂರು': '83', 'ಎಂಬತ್ತನಾಲ್ಕು': '84',
    'ಎಂಬತ್ತೈದು': '85', 'ಎಂಬತ್ತಾರು': '86', 'ಎಂಬತ್ತೇಳು': '87', 'ಎಂಬತ್ತೆಂಟು': '88', 'ಎಂಬತ್ತೊಂಬತ್ತು': '89',
    'ತೊಂಬತ್ತು': '90', 'ತೊಂಬತ್ತೊಂದು': '91', 'ತೊಂಬತ್ತೆರಡು': '92', 'ತೊಂಬತ್ತಮೂರು': '93', 'ತೊಂಬತ್ತನಾಲ್ಕು': '94',
    'ತೊಂಬತ್ತೈದು': '95', 'ತೊಂಬತ್ತಾರು': '96', 'ತೊಂಬತ್ತೇಳು': '97', 'ತೊಂಬತ್ತೆಂಟು': '98', 'ತೊಂಬತ್ತೊಂಬತ್ತು': '99'
};

// Include relaxed single-'ತ' regional Kannada spellings (e.g. ನಲ್ವತೈದು, ತೊಂಬತೆಂಟು)
const KN_TENS_STEMS = [
    ['2', 'ಇಪ್ಪ'], ['3', 'ಮೂವ'], ['4', 'ನಲವ'], ['4', 'ನಲ್ವ'],
    ['5', 'ಐವ'], ['6', 'ಅರವ'], ['7', 'ಎಪ್ಪ'], ['8', 'ಎಂಬ'], ['9', 'ತೊಂಬ']
];
const KN_ONES_JOINERS = [
    ['1', 'ೊಂದು'], ['2', 'ೆರಡು'], ['3', 'ಮೂರು'], ['4', 'ನಾಲ್ಕು'], ['4', 'ನಾಕು'],
    ['5', 'ೈದು'], ['6', 'ಾರು'], ['7', 'ೇಳು'], ['8', 'ೆಂಟು'], ['9', 'ೊಂಬತ್ತು']
];
for (const [tensDigit, stem] of KN_TENS_STEMS) {
    for (const [onesDigit, joiner] of KN_ONES_JOINERS) {
        const val = `${tensDigit}${onesDigit}`;
        for (const bridge of ['ತ್ತ', 'ತ']) {
            const key = `${stem}${bridge}${joiner}`;
            if (!COMPOUND_TWO_DIGIT_WORDS[key]) COMPOUND_TWO_DIGIT_WORDS[key] = val;
        }
    }
}

const MULTIPLIER_WORDS = {
    double: 2, twice: 2, 'ಡಬಲ್': 2, 'डबल': 2, 'दोहरा': 2,
    triple: 3, thrice: 3, 'ಟ್ರಿಪಲ್': 3, 'ट्रिपल': 3,
    quadruple: 4
};

const PHONE_CARRIER_WORDS = new Set([
    'my', 'mobile', 'phone', 'cell', 'telephone', 'number', 'no', 'is', 'it', 'its', "it's",
    'the', 'plus', 'country', 'code', 'india', 'indian', 'call', 'me', 'at', 'on', 'please', 'sir', 'madam',
    'ನನ್ನ', 'ಮೊಬೈಲ್', 'ಫೋನ್', 'ಸಂಖ್ಯೆ', 'ನಂಬರ್', 'ಇದು', 'ಆಗಿದೆ', 'ದಯವಿಟ್ಟು', 'ಪ್ಲಸ್',
    'मेरा', 'मेरी', 'मोबाइल', 'फ़ोन', 'फोन', 'नंबर', 'नम्बर', 'संख्या', 'यह', 'है', 'जी', 'कृपया', 'प्लस'
]);

const NATIVE_DIGIT_MAP = {
    '೦': '0', '೧': '1', '೨': '2', '೩': '3', '೪': '4',
    '೫': '5', '೬': '6', '೭': '7', '೮': '8', '೯': '9',
    '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
    '५': '5', '६': '6', '७': '7', '८': '8', '९': '9'
};

function toAsciiDigits(str) {
    return String(str || '')
        .split('')
        .map((ch) => NATIVE_DIGIT_MAP[ch] || ch)
        .join('');
}

/**
 * Extracts raw digits and validates strictly as an Indian 10-digit mobile number.
 * Never guesses missing or unclear digits.
 */
export function parseSpokenPhoneNumber(rawTranscript) {
    const raw = String(rawTranscript || '');
    if (!raw.trim()) {
        return {
            rawTranscript: raw,
            digits: '',
            normalizedPhone: '',
            digitCount: 0,
            isValid: false,
            prefixStripped: null,
            unclearTokens: [],
            reason: 'empty'
        };
    }

    // Normalize native Kannada / Devanagari numerals first, replace punctuation with spaces,
    // and separate glued digit/letter tokens cleanly.
    const asciiReady = toAsciiDigits(raw)
        .toLowerCase()
        .replace(/[,.\-|/।॥!?()+_]+/g, ' ')
        .replace(/(\d+)([^\d\s])/g, '$1 $2')
        .replace(/([^\d\s])(\d+)/g, '$1 $2')
        .trim();

    const tokens = asciiReady ? asciiReady.split(/\s+/) : [];
    const digitSegments = [];
    const unclearTokens = [];

    for (let i = 0; i < tokens.length; i += 1) {
        const token = tokens[i];
        if (!token) continue;

        if (PHONE_CARRIER_WORDS.has(token)) {
            continue;
        }

        // Multiplier ("double 9", "triple zero", "ಡಬಲ್ ಐದು", "डबल आठ")
        if (MULTIPLIER_WORDS[token]) {
            const count = MULTIPLIER_WORDS[token];
            const next = tokens[i + 1];
            const resolvedNext = next
                ? (/^\d$/.test(next) ? next : SINGLE_DIGIT_WORDS[next] || null)
                : null;
            if (resolvedNext) {
                digitSegments.push(resolvedNext.repeat(count));
                i += 1;
            } else {
                unclearTokens.push(token);
            }
            continue;
        }

        if (/^\d+$/.test(token)) {
            digitSegments.push(token);
            continue;
        }

        if (SINGLE_DIGIT_WORDS[token] !== undefined) {
            digitSegments.push(SINGLE_DIGIT_WORDS[token]);
            continue;
        }

        if (EN_TENS[token] !== undefined) {
            const tensVal = EN_TENS[token];
            const next = tokens[i + 1];
            if (next && EN_ONES_VAL[next] !== undefined) {
                digitSegments.push(String(tensVal + EN_ONES_VAL[next]));
                i += 1;
            } else {
                digitSegments.push(String(tensVal));
            }
            continue;
        }

        if (COMPOUND_TWO_DIGIT_WORDS[token] !== undefined) {
            digitSegments.push(COMPOUND_TWO_DIGIT_WORDS[token]);
            continue;
        }

        unclearTokens.push(token);
    }

    const rawDigits = digitSegments.join('');
    let candidate = rawDigits;
    let prefixStripped = null;

    // Strip country code +91 or STD 0 ONLY when exact length confirms an intact 10-digit Indian mobile follows.
    if (candidate.length === 12 && candidate.startsWith('91') && /^[6-9]\d{9}$/.test(candidate.slice(2))) {
        candidate = candidate.slice(2);
        prefixStripped = '+91';
    } else if (candidate.length === 11 && candidate.startsWith('0') && /^[6-9]\d{9}$/.test(candidate.slice(1))) {
        candidate = candidate.slice(1);
        prefixStripped = '0';
    }

    let reason = 'valid';
    if (!candidate) {
        reason = unclearTokens.length > 0 ? 'unclear_speech' : 'empty';
    } else if (candidate.length < 10) {
        reason = 'incomplete';
    } else if (candidate.length > 10) {
        reason = 'too_many_digits';
    } else if (!/^[6-9]\d{9}$/.test(candidate)) {
        reason = 'invalid_prefix';
    } else if (unclearTokens.length > 0) {
        reason = 'unclear_speech';
    }

    const isValid = reason === 'valid';

    return {
        rawTranscript: raw,
        digits: candidate,
        normalizedPhone: isValid ? candidate : '',
        digitCount: candidate.length,
        isValid,
        prefixStripped,
        unclearTokens,
        reason
    };
}

/**
 * Normalizes spoken digits/words into an ASCII digit string without truncating or guessing.
 */
export function normalizeToDigits(str) {
    return parseSpokenPhoneNumber(str).digits;
}

/**
 * Formats a 10-digit string for clear digit-by-digit speech readback.
 */
export function formatDigitsForReadback(digits) {
    const clean = String(digits || '').replace(/\D/g, '');
    if (!clean) return '';
    if (clean.length === 10) {
        return `${clean.slice(0, 5).split('').join(' ')}, ${clean.slice(5).split('').join(' ')}`;
    }
    return clean.split('').join(' ');
}

/**
 * Cleans ONLY whitespace and trailing sentence punctuation while strictly
 * preserving the user's exact spelling and language script.
 */
export function normalizeSpokenTextField(rawTranscript) {
    return String(rawTranscript || '')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/[.。,!?;:।॥]+$/g, '')
        .trim();
}

const NAME_INTRO_PATTERNS = [
    /^my name is\s+(.+)$/i,
    /^i am\s+(.+)$/i,
    /^this is\s+(.+)$/i,
    /^ನನ್ನ ಹೆಸರು\s+(.+)$/,
    /^मेरा नाम\s+(.+?)(?:\s+है)?$/,
    /^मैं\s+(.+?)(?:\s+हूँ|\s+हूं)?$/
];

/**
 * Preserves the captured name verbatim (trimmed of edge punctuation only),
 * and optionally suggests removing a detected intro phrase without applying
 * any modification unless the user explicitly clicks/confirms.
 */
export function prepareSpokenName(rawTranscript) {
    const preserved = normalizeSpokenTextField(rawTranscript);
    let suggestedName = null;

    for (const pattern of NAME_INTRO_PATTERNS) {
        const match = preserved.match(pattern);
        if (match && match[1]) {
            const candidate = normalizeSpokenTextField(match[1]);
            if (candidate && candidate !== preserved) {
                suggestedName = candidate;
                break;
            }
        }
    }

    return {
        preserved,
        suggestedName
    };
}

export function validatePersonName(name) {
    const cleaned = normalizeSpokenTextField(name);
    if (!cleaned) {
        return { isValid: false, cleaned: '', reason: 'empty' };
    }
    if (cleaned.length < 2) {
        return { isValid: false, cleaned, reason: 'too_short' };
    }
    if (/\d/.test(cleaned)) {
        return { isValid: false, cleaned, reason: 'contains_digits' };
    }
    if (!/\p{L}/u.test(cleaned)) {
        return { isValid: false, cleaned, reason: 'no_letters' };
    }
    return { isValid: true, cleaned, reason: 'valid' };
}

export function validateLocationText(location) {
    const cleaned = normalizeSpokenTextField(location);
    if (!cleaned) {
        return { isValid: false, cleaned: '', reason: 'empty' };
    }
    if (cleaned.length < 2 || !/\p{L}/u.test(cleaned)) {
        return { isValid: false, cleaned, reason: 'invalid' };
    }
    return { isValid: true, cleaned, reason: 'valid' };
}

export function validateCropText(crop) {
    const cleaned = normalizeSpokenTextField(crop);
    if (!cleaned) {
        return { isValid: false, cleaned: '', reason: 'empty' };
    }
    if (cleaned.length < 2 || !/\p{L}/u.test(cleaned)) {
        return { isValid: false, cleaned, reason: 'invalid' };
    }
    return { isValid: true, cleaned, reason: 'valid' };
}

const UNCLEAR_PASSWORD_ARTIFACT = /\*{2,}|\[(?:unclear|inaudible|unrecognized|unknown)\]|\uFFFD/i;

/**
 * Preserves spoken password characters exactly as recognized (casing, letters in any script,
 * digits, and special characters) without transforming words or guessing unclear characters.
 */
export function prepareSpokenPassword(rawTranscript) {
    const preserved = String(rawTranscript || '').trim();
    if (!preserved) {
        return { preserved: '', hasUnclearArtifacts: false, isValid: false, reason: 'empty' };
    }
    if (UNCLEAR_PASSWORD_ARTIFACT.test(preserved)) {
        return { preserved, hasUnclearArtifacts: true, isValid: false, reason: 'unclear_speech' };
    }
    return { preserved, hasUnclearArtifacts: false, isValid: true, reason: 'valid' };
}

export function validateSpokenPassword(password) {
    const value = String(password || '');
    if (!value) {
        return { isValid: false, value: '', reason: 'empty' };
    }
    if (UNCLEAR_PASSWORD_ARTIFACT.test(value)) {
        return { isValid: false, value, reason: 'unclear_speech' };
    }
    return { isValid: true, value, reason: 'valid' };
}
