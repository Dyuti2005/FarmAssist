import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Mic, X, Check, RefreshCw, AlertCircle, Volume2 } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import {
    speakText,
    stopSpeaking,
    getRecognitionLanguage,
    parseSpokenPhoneNumber,
    formatDigitsForReadback,
    normalizeSpokenTextField,
    prepareSpokenName,
    validatePersonName,
    validateLocationText,
    validateCropText,
    prepareSpokenPassword,
    validateSpokenPassword
} from '../../services/voice/speechService';
import { useVoiceInput } from '../../hooks/useVoiceInput';

function inferFieldType(step) {
    if (step?.fieldType) return step.fieldType;
    const key = step?.promptKey || '';
    if (key === 'tts_ask_mobile' || key === 'tts_ask_phone') return 'phone';
    if (key === 'tts_ask_password') return 'password';
    if (key === 'tts_ask_name') return 'name';
    if (key === 'tts_ask_location') return 'location';
    if (key === 'tts_ask_crop') return 'crop';
    return 'text';
}

export default function VoiceGuidedInput({ steps, onComplete, onCancel }) {
    const { lang, t, formatNumber } = useLanguage();
    const [currentStepIndex, setCurrentStepIndex] = useState(0);
    const [liveTranscript, setLiveTranscript] = useState('');
    const [capturedTranscript, setCapturedTranscript] = useState('');
    const [editableValue, setEditableValue] = useState('');
    const [nameSuggestion, setNameSuggestion] = useState(null);
    const [hasAttemptedCapture, setHasAttemptedCapture] = useState(false);
    const [validationError, setValidationError] = useState('');
    const [phoneStatus, setPhoneStatus] = useState(null);
    const [isPrompting, setIsPrompting] = useState(false);
    const [isReadingBack, setIsReadingBack] = useState(false);

    const { isListening, status, error, clearError, startListening, stopListening, abortListening } = useVoiceInput();

    const stepFlowIdRef = useRef(0);
    const confirmingRef = useRef(false);
    const completedRef = useRef(false);

    const activeStep = steps[currentStepIndex];
    const fieldType = inferFieldType(activeStep);
    const recLang = getRecognitionLanguage(lang);

    const readBackValue = useCallback((valueToRead, type) => {
        if (!valueToRead) return;
        const textToSpeak = type === 'phone'
            ? formatDigitsForReadback(valueToRead)
            : valueToRead;
        if (!textToSpeak) return;

        setIsReadingBack(true);
        speakText(`${textToSpeak}. ${t('tts_confirm_value') || t('is_this_correct') || 'Is this correct?'}`, recLang, () => {
            setIsReadingBack(false);
        });
    }, [recLang, t]);

    const applyCapturedTranscript = useCallback((rawText) => {
        const cleanedRaw = String(rawText || '').trim();
        setCapturedTranscript(cleanedRaw);
        setHasAttemptedCapture(true);
        setValidationError('');
        setNameSuggestion(null);
        setPhoneStatus(null);

        if (!cleanedRaw) {
            setEditableValue('');
            return;
        }

        if (fieldType === 'phone') {
            const parsed = parseSpokenPhoneNumber(cleanedRaw);
            setPhoneStatus(parsed);
            setEditableValue(parsed.digits);
            if (parsed.isValid) {
                readBackValue(parsed.normalizedPhone, 'phone');
            } else if (parsed.reason === 'too_many_digits') {
                setValidationError(t('err_mobile_too_many') || 'More than 10 digits were captured. Please repeat your 10-digit mobile number clearly.');
            } else if (parsed.reason === 'invalid_prefix') {
                setValidationError(t('err_mobile_prefix') || 'Indian mobile numbers must be 10 digits starting with 6, 7, 8, or 9.');
            } else if (parsed.reason === 'unclear_speech') {
                setValidationError(t('err_mobile_unclear') || 'Some spoken words were unclear. Please verify the digits or speak again.');
            } else {
                setValidationError(t('err_mobile_incomplete') || 'I may not have heard exactly 10 digits. Please speak again clearly.');
            }
            return;
        }

        if (fieldType === 'name') {
            const { preserved, suggestedName } = prepareSpokenName(cleanedRaw);
            setEditableValue(preserved);
            setNameSuggestion(suggestedName);
            const validation = validatePersonName(preserved);
            if (!validation.isValid) {
                setValidationError(t('err_name_invalid') || 'Please provide a valid name using letters only (at least 2 characters).');
            } else {
                readBackValue(preserved, 'name');
            }
            return;
        }

        if (fieldType === 'password') {
            const parsed = prepareSpokenPassword(cleanedRaw);
            setEditableValue(parsed.preserved);
            if (parsed.hasUnclearArtifacts) {
                setValidationError(t('err_password_unclear') || 'Some password characters were unclear. Please speak again clearly or type it manually.');
            }
            return;
        }

        const normalized = normalizeSpokenTextField(cleanedRaw);
        setEditableValue(normalized);
        if (normalized) {
            readBackValue(normalized, fieldType);
        }
    }, [fieldType, readBackValue, t]);

    const beginListeningForStep = useCallback((flowId) => {
        if (stepFlowIdRef.current !== flowId) return;
        setIsPrompting(false);
        clearError();
        startListening(
            (finalTranscript, interimTranscript, combined) => {
                if (stepFlowIdRef.current !== flowId) return;
                setLiveTranscript(combined || `${finalTranscript} ${interimTranscript}`.trim());
            },
            recLang,
            (completeTranscript) => {
                if (stepFlowIdRef.current !== flowId) return;
                setLiveTranscript('');
                applyCapturedTranscript(completeTranscript);
            },
            {
                continuous: true,
                silenceMs: fieldType === 'phone' ? 4800 : 3800,
                initialWaitMs: 8500
            }
        );
    }, [applyCapturedTranscript, clearError, fieldType, recLang, startListening]);

    const handleStartStep = useCallback(() => {
        const flowId = ++stepFlowIdRef.current;
        stopSpeaking();
        abortListening();
        confirmingRef.current = false;
        setValidationError('');
        setLiveTranscript('');
        setCapturedTranscript('');
        setEditableValue('');
        setNameSuggestion(null);
        setPhoneStatus(null);
        setHasAttemptedCapture(false);
        setIsReadingBack(false);
        setIsPrompting(true);

        speakText(t(activeStep.promptKey), recLang, () => {
            beginListeningForStep(flowId);
        });
    }, [abortListening, activeStep, beginListeningForStep, recLang, t]);

    const toggleListening = () => {
        if (isPrompting) {
            stopSpeaking();
            beginListeningForStep(stepFlowIdRef.current);
            return;
        }
        if (isListening) {
            stopListening();
        } else {
            handleStartStep();
        }
    };

    useEffect(() => {
        confirmingRef.current = false;
        handleStartStep();
        return () => {
            stepFlowIdRef.current += 1;
            abortListening();
            stopSpeaking();
        };
    }, [currentStepIndex, lang]);

    const handleEditableChange = (value) => {
        stopSpeaking();
        setIsReadingBack(false);
        setValidationError('');
        setNameSuggestion(null);

        if (fieldType === 'phone') {
            const digitsOnly = String(value || '').replace(/\D/g, '').slice(0, 12);
            setEditableValue(digitsOnly);
            const parsed = parseSpokenPhoneNumber(digitsOnly);
            setPhoneStatus(parsed);
        } else {
            setEditableValue(value);
        }
    };

    const handleConfirm = () => {
        if (confirmingRef.current || completedRef.current || isListening) return;

        let finalValue = editableValue;

        if (fieldType === 'phone') {
            const parsed = parseSpokenPhoneNumber(editableValue);
            const hasUneditedUnclear = phoneStatus?.reason === 'unclear_speech' && editableValue === phoneStatus?.digits;
            setPhoneStatus(parsed);
            if (!parsed.isValid || hasUneditedUnclear) {
                if (hasUneditedUnclear) {
                    setValidationError(t('err_mobile_unclear') || 'Some spoken words were unclear. Please verify the 10 digits or speak again.');
                } else if (parsed.reason === 'too_many_digits') {
                    setValidationError(t('err_mobile_too_many') || 'More than 10 digits were captured. Please enter 10 digits.');
                } else if (parsed.reason === 'invalid_prefix') {
                    setValidationError(t('err_mobile_prefix') || 'Indian mobile numbers must be 10 digits starting with 6, 7, 8, or 9.');
                } else {
                    setValidationError(t('err_mobile_incomplete') || 'Please provide an exact 10-digit Indian mobile number.');
                }
                return;
            }
            finalValue = parsed.normalizedPhone;
        } else if (fieldType === 'password') {
            const validation = validateSpokenPassword(editableValue);
            if (!validation.isValid) {
                setValidationError(
                    validation.reason === 'unclear_speech'
                        ? (t('err_password_unclear') || 'Some password characters were unclear. Please speak again clearly or type it manually.')
                        : (t('err_pwd_req') || 'Please enter your password.')
                );
                return;
            }
            finalValue = validation.value;
        } else if (fieldType === 'name') {
            const validation = validatePersonName(editableValue);
            if (!validation.isValid) {
                setValidationError(t('err_name_invalid') || 'Please provide a valid name using letters only (at least 2 characters).');
                return;
            }
            finalValue = validation.cleaned;
        } else if (fieldType === 'location') {
            const validation = validateLocationText(editableValue);
            if (!validation.isValid) {
                setValidationError(t('err_loc_req') || 'Please provide a valid location.');
                return;
            }
            finalValue = validation.cleaned;
        } else if (fieldType === 'crop') {
            const validation = validateCropText(editableValue);
            if (!validation.isValid) {
                setValidationError(t('crop_name_required') || 'Crop name is required.');
                return;
            }
            finalValue = validation.cleaned;
        } else {
            finalValue = normalizeSpokenTextField(editableValue);
            if (!finalValue) {
                setValidationError(t('err_not_understood') || 'Please speak or type a value before confirming.');
                return;
            }
        }

        confirmingRef.current = true;
        stepFlowIdRef.current += 1;
        stopSpeaking();
        abortListening();
        setValidationError('');
        activeStep.onFill(finalValue);

        if (currentStepIndex < steps.length - 1) {
            setCurrentStepIndex((prev) => prev + 1);
        } else {
            completedRef.current = true;
            onComplete();
        }
    };

    const handleCancel = () => {
        stepFlowIdRef.current += 1;
        abortListening();
        stopSpeaking();
        onCancel();
    };

    const showReviewCard = !isListening && !isPrompting && (hasAttemptedCapture || Boolean(error) || Boolean(editableValue));

    const pulseStyle = isListening ? {
        animation: 'pulse 1.5s infinite',
        boxShadow: '0 0 0 0 rgba(65, 171, 93, 0.7)'
    } : {};

    return (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(247, 252, 245, 0.98)', zIndex: 9999, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '24px', overflowY: 'auto' }}>
            <button type="button" onClick={handleCancel} aria-label={t('close') || 'Close'} style={{ position: 'absolute', top: '24px', right: '24px', padding: '8px', color: 'var(--color-green-dark)', background: 'transparent', border: 'none', cursor: 'pointer' }}>
                <X size={32} />
            </button>

            <div style={{ textAlign: 'center', marginBottom: '28px', maxWidth: '460px' }}>
                <h2 style={{ color: 'var(--color-green-deep)', fontSize: '1.5rem', fontWeight: 800, marginBottom: '8px' }}>
                    {t(activeStep.promptKey)}
                </h2>
                <p style={{ color: 'var(--color-green-medium)', margin: 0 }}>
                    {formatNumber(currentStepIndex + 1)} / {formatNumber(steps.length)}
                </p>
            </div>

            <button
                type="button"
                onClick={toggleListening}
                aria-label={isListening ? (t('stop_listening') || 'Stop listening') : (t('start_voice_input') || 'Start voice input')}
                style={{
                    width: '112px',
                    height: '112px',
                    backgroundColor: isListening ? 'var(--color-green-primary)' : 'var(--color-white)',
                    border: `4px solid ${isListening ? 'var(--color-green-primary)' : 'var(--color-green-light)'}`,
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: '24px',
                    cursor: 'pointer',
                    transition: 'all 0.3s ease',
                    ...pulseStyle
                }}
            >
                <Mic size={44} color={isListening ? 'var(--color-white)' : 'var(--color-green-primary)'} />
            </button>

            {isPrompting && (
                <div style={{ color: 'var(--color-green-primary)', fontWeight: 700, fontSize: '1.1rem', marginBottom: '20px', textAlign: 'center' }}>
                    <div>{t('assistant_speaking') || 'Assistant is speaking...'}</div>
                    <button
                        type="button"
                        onClick={toggleListening}
                        style={{ marginTop: '10px', padding: '6px 14px', borderRadius: '999px', border: '1px solid var(--color-green-light)', backgroundColor: 'var(--color-white)', color: 'var(--color-green-deep)', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer' }}
                    >
                        {t('tap_mic_skip') || 'Tap mic to speak now'}
                    </button>
                </div>
            )}

            {isListening && (
                <div style={{ color: 'var(--color-green-primary)', fontWeight: 700, fontSize: '1.15rem', marginBottom: '16px', textAlign: 'center' }}>
                    {status === 'processing' ? (t('voice_processing') || 'Finalizing speech...') : (t('listening') || 'Listening...')}
                    <div style={{ fontSize: '0.9rem', fontWeight: 500, color: 'var(--color-green-dark)', marginTop: '4px' }}>
                        {t('speak_now') || 'Speak now...'}
                    </div>
                </div>
            )}

            {isListening && liveTranscript && (
                <div style={{ backgroundColor: 'var(--color-white)', padding: '12px 20px', borderRadius: '12px', border: '1px solid var(--color-green-light)', fontStyle: 'italic', color: 'var(--color-green-medium)', marginBottom: '16px', maxWidth: '420px', textAlign: 'center' }}>
                    "{liveTranscript}"
                    {fieldType === 'phone' && (
                        <div style={{ marginTop: '6px', fontStyle: 'normal', fontWeight: 700, color: 'var(--color-green-deep)', fontSize: '0.9rem' }}>
                            {t('digits_detected') || 'Extracted digits'}: {parseSpokenPhoneNumber(liveTranscript).digits || '—'} ({formatNumber(parseSpokenPhoneNumber(liveTranscript).digitCount)}/{formatNumber(10)})
                        </div>
                    )}
                </div>
            )}

            {showReviewCard && (
                <div style={{ backgroundColor: 'var(--color-white)', padding: '24px', borderRadius: '16px', boxShadow: '0 8px 24px rgba(0, 90, 50, 0.1)', width: '100%', maxWidth: '430px', textAlign: 'center' }}>
                    {error && !capturedTranscript && (
                        <div style={{ color: '#D32F2F', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', marginBottom: '12px', fontSize: '0.92rem', fontWeight: 600 }}>
                            <AlertCircle size={18} style={{ flexShrink: 0 }} />
                            <span>{error}</span>
                        </div>
                    )}

                    {capturedTranscript && (
                        <div style={{ fontSize: '0.85rem', color: 'var(--color-green-medium)', marginBottom: '10px', textAlign: 'left', backgroundColor: 'var(--color-bg-lightest)', padding: '8px 12px', borderRadius: '8px' }}>
                            <strong>{t('heard_text') || 'Heard speech'}:</strong> "{capturedTranscript}"
                        </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                        <p style={{ color: 'var(--color-green-medium)', fontSize: '0.9rem', margin: 0, fontWeight: 600 }}>
                            {capturedTranscript ? (t('you_said') || 'You said:') : (t('type_manually_fallback') || 'Or type manually below')}
                        </p>
                        {editableValue && (
                            <button
                                type="button"
                                onClick={() => readBackValue(editableValue, fieldType)}
                                disabled={isReadingBack}
                                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 10px', borderRadius: '999px', border: '1px solid var(--color-green-light)', backgroundColor: 'var(--color-bg-lightest)', color: 'var(--color-green-deep)', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer' }}
                            >
                                <Volume2 size={14} /> {t('read_back') || 'Read back'}
                            </button>
                        )}
                    </div>

                    <input
                        type={fieldType === 'phone' ? 'tel' : 'text'}
                        inputMode={fieldType === 'phone' ? 'numeric' : 'text'}
                        autoComplete="off"
                        value={editableValue}
                        onChange={(e) => handleEditableChange(e.target.value)}
                        placeholder={
                            fieldType === 'phone'
                                ? (t('enter_mobile') || '10-digit mobile number')
                                : fieldType === 'password'
                                    ? (t('enter_login_password') || 'Enter your password')
                                    : (t('enter_name') || '')
                        }
                        style={{
                            width: '100%',
                            padding: '12px',
                            fontSize: '1.2rem',
                            fontWeight: 700,
                            color: 'var(--color-green-deep)',
                            border: `2px solid ${validationError ? '#D32F2F' : 'var(--color-green-primary)'}`,
                            borderRadius: '12px',
                            marginBottom: '10px',
                            textAlign: 'center',
                            backgroundColor: 'var(--color-bg-lightest)',
                            boxSizing: 'border-box'
                        }}
                    />

                    {fieldType === 'phone' && (
                        <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: '10px', color: phoneStatus?.isValid ? 'var(--color-green-primary)' : 'var(--color-green-medium)' }}>
                            {t('digits_detected') || 'Extracted digits'}: {formatNumber(editableValue.length)}/{formatNumber(10)}
                        </div>
                    )}

                    {fieldType === 'name' && nameSuggestion && nameSuggestion !== editableValue && (
                        <button
                            type="button"
                            onClick={() => {
                                setEditableValue(nameSuggestion);
                                setNameSuggestion(null);
                                readBackValue(nameSuggestion, 'name');
                            }}
                            style={{ marginBottom: '12px', padding: '6px 12px', borderRadius: '999px', border: '1px solid var(--color-green-primary)', backgroundColor: 'var(--color-green-very-light)', color: 'var(--color-green-deep)', fontSize: '0.85rem', fontWeight: 700, cursor: 'pointer' }}
                        >
                            {t('use_clean_name') || 'Use clean name'}: "{nameSuggestion}"
                        </button>
                    )}

                    {validationError && (
                        <div role="alert" style={{ color: '#D32F2F', marginBottom: '14px', fontSize: '0.88rem', fontWeight: 600 }}>
                            {validationError}
                        </div>
                    )}

                    <p style={{ color: 'var(--color-green-dark)', fontWeight: 600, marginBottom: '16px', fontSize: '0.95rem' }}>
                        {t('is_this_correct') || 'Is this correct?'}
                    </p>

                    <div style={{ display: 'flex', gap: '12px' }}>
                        <button
                            type="button"
                            onClick={handleStartStep}
                            style={{ flex: 1, padding: '14px', borderRadius: '12px', border: '1px solid var(--color-green-primary)', backgroundColor: 'transparent', color: 'var(--color-green-primary)', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontSize: '0.9rem', cursor: 'pointer' }}
                        >
                            <RefreshCw size={18} /> {t('speak_again')}
                        </button>
                        <button
                            type="button"
                            onClick={handleConfirm}
                            disabled={fieldType === 'phone' && parseSpokenPhoneNumber(editableValue).isValid === false && editableValue.length === 0}
                            style={{ flex: 1, padding: '14px', borderRadius: '12px', backgroundColor: 'var(--color-green-deep)', border: 'none', color: 'var(--color-white)', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontSize: '0.9rem', cursor: 'pointer' }}
                        >
                            <Check size={18} /> {t('correct')}
                        </button>
                    </div>
                </div>
            )}

            <style>{`
        @keyframes pulse {
          0% { box-shadow: 0 0 0 0 rgba(65, 171, 93, 0.7); }
          70% { box-shadow: 0 0 0 20px rgba(65, 171, 93, 0); }
          100% { box-shadow: 0 0 0 0 rgba(65, 171, 93, 0); }
        }
      `}</style>
        </div>
    );
}
