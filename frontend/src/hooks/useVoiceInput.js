import { useState, useRef, useCallback, useEffect } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { createSpeechSessionController } from '../services/voice/speechSessionController.js';

export function useVoiceInput() {
    const { lang, t } = useLanguage();
    const [isListening, setIsListening] = useState(false);
    const [status, setStatus] = useState('idle');
    const [error, setError] = useState(null);
    const [transcript, setTranscript] = useState({ final: '', interim: '', combined: '' });

    const controllerRef = useRef(null);
    if (!controllerRef.current) {
        controllerRef.current = createSpeechSessionController();
    }

    const SpeechRecognitionAPI = typeof window !== 'undefined'
        ? (window.SpeechRecognition || window.webkitSpeechRecognition)
        : null;
    const isSupported = Boolean(SpeechRecognitionAPI);

    const translateError = useCallback((code) => {
        if (code === 'not-supported' || code === 'start-failed') {
            return t?.('err_no_support') || 'Voice input is not supported on this browser.';
        }
        if (code === 'not-allowed' || code === 'service-not-allowed') {
            return t?.('err_mic_req') || 'Microphone permission is required.';
        }
        if (code === 'audio-capture') {
            return t?.('err_no_microphone') || 'No microphone detected. Please connect one or type manually.';
        }
        if (code === 'network') {
            return t?.('err_voice_network') || 'Voice service connection error. Please retry or type manually.';
        }
        if (code === 'no-speech') {
            return t?.('err_no_speech') || t?.('err_not_understood') || 'No speech detected. Please speak again.';
        }
        return t?.('err_not_understood') || 'Could not understand speech. Please try again.';
    }, [t]);

    const stopListening = useCallback(() => {
        const stopped = controllerRef.current.stop(setStatus);
        if (!stopped) setIsListening(false);
    }, []);

    const abortListening = useCallback(() => {
        controllerRef.current.abort({
            onListeningChange: setIsListening,
            onStatusChange: setStatus
        });
    }, []);

    const clearError = useCallback(() => setError(null), []);

    const startListening = useCallback((onResultCallback, overrideLang = null, onEndCallback = null, options = {}) => {
        const {
            continuous = true,
            silenceMs = 4000,
            initialWaitMs = 8000,
            onErrorCallback = null
        } = options;

        setError(null);
        const RecognitionCtor = typeof window !== 'undefined'
            ? (window.SpeechRecognition || window.webkitSpeechRecognition)
            : null;

        return controllerRef.current.start({
            RecognitionCtor,
            language: overrideLang || lang,
            continuous,
            silenceMs,
            initialWaitMs,
            translateError,
            onListeningChange: setIsListening,
            onStatusChange: setStatus,
            onTranscriptChange: setTranscript,
            onResult: onResultCallback,
            onEnd: onEndCallback,
            onError: (code, msg) => {
                setError(msg);
                if (onErrorCallback) onErrorCallback(code, msg);
            }
        });
    }, [lang, translateError]);

    useEffect(() => {
        return () => {
            controllerRef.current?.abort();
        };
    }, []);

    return {
        isListening,
        isSupported,
        status,
        transcript,
        error,
        clearError,
        startListening,
        stopListening,
        abortListening
    };
}
