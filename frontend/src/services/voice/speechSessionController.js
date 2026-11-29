import { getRecognitionLanguage, mergeRecognitionResults } from '../../utils/voiceInputProcessor.js';

/**
 * Pure controller managing Web Speech API session lifecycle,
 * duplicate/stale event isolation, silence timeouts, and structured errors.
 */
export function createSpeechSessionController() {
    let activeRec = null;
    let sessionId = 0;
    let silenceTimer = null;
    let abortedByUser = false;
    let latestTranscript = { final: '', interim: '', combined: '' };

    const clearTimers = () => {
        if (silenceTimer) {
            clearTimeout(silenceTimer);
            silenceTimer = null;
        }
    };

    const detachAndAbort = () => {
        clearTimers();
        if (!activeRec) return;
        activeRec.onstart = null;
        activeRec.onresult = null;
        activeRec.onspeechend = null;
        activeRec.onnomatch = null;
        activeRec.onerror = null;
        activeRec.onend = null;
        try {
            activeRec.abort();
        } catch {
            // Ignore invalid state if recognition already stopped
        }
        activeRec = null;
    };

    const stop = (onStatusChange) => {
        clearTimers();
        if (activeRec) {
            if (onStatusChange) onStatusChange('processing');
            try {
                activeRec.stop();
            } catch {
                // Ignore if already ended
            }
            return true;
        }
        return false;
    };

    const abort = (callbacks = {}) => {
        sessionId += 1;
        abortedByUser = true;
        detachAndAbort();
        if (callbacks.onListeningChange) callbacks.onListeningChange(false);
        if (callbacks.onStatusChange) callbacks.onStatusChange('idle');
    };

    const start = ({
        RecognitionCtor,
        language,
        continuous = true,
        silenceMs = 4000,
        initialWaitMs = 8000,
        translateError,
        onListeningChange,
        onStatusChange,
        onTranscriptChange,
        onResult,
        onEnd,
        onError
    }) => {
        const mySessionId = ++sessionId;
        abortedByUser = false;
        detachAndAbort();

        latestTranscript = { final: '', interim: '', combined: '' };
        if (onTranscriptChange) onTranscriptChange(latestTranscript);

        if (!RecognitionCtor) {
            const msg = translateError('not-supported');
            if (onListeningChange) onListeningChange(false);
            if (onStatusChange) onStatusChange('error');
            if (onError) onError('not-supported', msg);
            return false;
        }

        let hasEnded = false;
        let hadFatalError = false;

        const scheduleSilenceStop = (ms) => {
            clearTimers();
            silenceTimer = setTimeout(() => {
                if (sessionId !== mySessionId || !activeRec) return;
                try {
                    activeRec.stop();
                } catch {
                    // Ignore already stopped
                }
            }, ms);
        };

        const finalizeOnce = () => {
            if (hasEnded || sessionId !== mySessionId) return;
            hasEnded = true;
            clearTimers();
            activeRec = null;
            if (onListeningChange) onListeningChange(false);

            const completeTranscript = latestTranscript.combined.trim();
            if (!completeTranscript && !hadFatalError && !abortedByUser) {
                if (onStatusChange) onStatusChange('error');
                if (onError) onError('no-speech', translateError('no-speech'));
            } else if (!hadFatalError) {
                if (onStatusChange) onStatusChange('ended');
            }

            if (onEnd && !abortedByUser) {
                onEnd(completeTranscript);
            }
        };

        try {
            const rec = new RecognitionCtor();
            rec.lang = getRecognitionLanguage(language);
            rec.continuous = continuous;
            rec.interimResults = true;
            rec.maxAlternatives = 3;

            rec.onstart = () => {
                if (sessionId !== mySessionId) return;
                if (onListeningChange) onListeningChange(true);
                if (onStatusChange) onStatusChange('listening');
                scheduleSilenceStop(initialWaitMs);
            };

            rec.onresult = (event) => {
                if (sessionId !== mySessionId) return;
                scheduleSilenceStop(silenceMs);

                const merged = mergeRecognitionResults(event?.results);
                latestTranscript = merged;
                if (onTranscriptChange) onTranscriptChange(merged);
                if (onResult) onResult(merged.final, merged.interim, merged.combined);
            };

            rec.onspeechend = () => {
                if (sessionId !== mySessionId) return;
                if (onStatusChange) onStatusChange('processing');
                scheduleSilenceStop(1800);
            };

            rec.onnomatch = () => {
                if (sessionId !== mySessionId) return;
                const msg = translateError('nomatch');
                if (onStatusChange) onStatusChange('error');
                if (onError) onError('nomatch', msg);
            };

            rec.onerror = (event) => {
                if (sessionId !== mySessionId) return;
                clearTimers();
                const code = event?.error || 'unknown';
                if (code === 'aborted') return;

                if (['not-allowed', 'service-not-allowed', 'audio-capture', 'network'].includes(code) || code !== 'no-speech') {
                    hadFatalError = true;
                }
                const msg = translateError(code);
                if (onStatusChange) onStatusChange('error');
                if (onError) onError(code, msg);
            };

            rec.onend = () => {
                finalizeOnce();
            };

            activeRec = rec;
            rec.start();
            return true;
        } catch {
            if (onListeningChange) onListeningChange(false);
            if (onStatusChange) onStatusChange('error');
            const msg = translateError('start-failed');
            if (onError) onError('start-failed', msg);
            return false;
        }
    };

    return {
        start,
        stop,
        abort,
        getActiveRecognition: () => activeRec
    };
}
