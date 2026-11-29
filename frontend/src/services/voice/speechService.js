export {
    getRecognitionLanguage,
    mergeRecognitionResults,
    parseSpokenPhoneNumber,
    normalizeToDigits,
    formatDigitsForReadback,
    normalizeSpokenTextField,
    prepareSpokenName,
    validatePersonName,
    validateLocationText,
    validateCropText,
    prepareSpokenPassword,
    validateSpokenPassword
} from '../../utils/voiceInputProcessor.js';

export const getVoices = () => {
    return new Promise((resolve) => {
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
            resolve([]);
            return;
        }

        const existing = window.speechSynthesis.getVoices();
        if (existing.length > 0) {
            resolve(existing);
            return;
        }

        let resolved = false;
        const finish = () => {
            if (resolved) return;
            resolved = true;
            window.speechSynthesis.onvoiceschanged = null;
            resolve(window.speechSynthesis.getVoices() || []);
        };

        const timer = setTimeout(finish, 600);
        window.speechSynthesis.onvoiceschanged = () => {
            clearTimeout(timer);
            finish();
        };
    });
};

export const stopSpeaking = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
            window.speechSynthesis.cancel();
        } catch {
            // Ignore cancel errors
        }
    }
};

export const speakText = async (text, langCode, callback) => {
    let hasReturned = false;
    let safetyTimer = null;

    const safeCallback = () => {
        if (safetyTimer) {
            clearTimeout(safetyTimer);
            safetyTimer = null;
        }
        if (!hasReturned) {
            hasReturned = true;
            if (callback) callback();
        }
    };

    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) {
        safeCallback();
        return;
    }

    stopSpeaking();

    // Safeguard ensures TTS hangs/missing OS language packs never lock the mic UI.
    const estimatedMs = Math.max(4000, Math.min(12000, String(text).length * 160));
    safetyTimer = setTimeout(safeCallback, estimatedMs);

    try {
        const voices = await getVoices();
        const utterance = new SpeechSynthesisUtterance(String(text));

        const targetLang = langCode || 'en-IN';
        const baseLang = targetLang.split('-')[0];

        const voice =
            voices.find((v) => v.lang === targetLang || v.lang.replace('_', '-') === targetLang) ||
            voices.find((v) => v.lang.startsWith(baseLang) || v.name.toLowerCase().includes(baseLang)) ||
            voices.find((v) => v.default) ||
            voices[0];

        if (voice) {
            utterance.voice = voice;
        }
        utterance.lang = targetLang;
        utterance.onend = safeCallback;
        utterance.onerror = safeCallback;

        window.speechSynthesis.speak(utterance);
    } catch {
        safeCallback();
    }
};
