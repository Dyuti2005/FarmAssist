import React, { useState, useCallback, useEffect } from 'react';
import { Mic, MicOff, Volume2, Check, RefreshCw } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useVoiceInput } from '../../hooks/useVoiceInput';
import {
    getRecognitionLanguage,
    parseSpokenPhoneNumber,
    formatDigitsForReadback,
    normalizeSpokenTextField,
    prepareSpokenName,
    validatePersonName,
    validateLocationText,
    validateCropText,
    prepareSpokenPassword,
    speakText,
    stopSpeaking
} from '../../services/voice/speechService';

/**
 * Separates speech capture, text normalization, confirmation, and field validation for any form input.
 */
export function useVoiceField({
    fieldType = 'text',
    value = '',
    onApplyValue,
    onFieldError,
    overrideLang = null,
    requireConfirmation = false,
    onConfirmationChange = null
}) {
    const { lang, t, formatNumber } = useLanguage();
    const { isListening, status, error, clearError, startListening, stopListening } = useVoiceInput();
    const [liveText, setLiveText] = useState('');
    const [pendingReview, setPendingReview] = useState(null);
    const [isConfirmed, setIsConfirmed] = useState(false);

    const recLang = getRecognitionLanguage(overrideLang || lang);

    useEffect(() => {
        if (!value && pendingReview && !pendingReview.isError) {
            setPendingReview(null);
            setIsConfirmed(false);
            onConfirmationChange?.(false);
        }
    }, [value, pendingReview, onConfirmationChange]);

    const toggleListening = useCallback(() => {
        if (isListening) {
            stopListening();
            return;
        }

        stopSpeaking();
        clearError();
        setLiveText('');
        setPendingReview(null);
        setIsConfirmed(false);

        startListening(
            (_final, _interim, combined) => {
                setLiveText(combined || '');
            },
            recLang,
            (completeTranscript) => {
                setLiveText('');
                const raw = String(completeTranscript || '').trim();
                if (!raw) return;

                if (fieldType === 'phone') {
                    const parsed = parseSpokenPhoneNumber(raw);
                    if (parsed.isValid) {
                        onApplyValue(parsed.normalizedPhone);
                        if (onFieldError) onFieldError(null);
                        setIsConfirmed(!requireConfirmation);
                        onConfirmationChange?.(requireConfirmation);
                        setPendingReview({
                            raw,
                            value: parsed.normalizedPhone,
                            isError: false,
                            message: `${t('recognised_label') || 'Recognised'}: ${parsed.normalizedPhone} (${t('digits_detected') || 'Extracted digits'}: ${formatNumber(10)}/${formatNumber(10)})`
                        });
                    } else {
                        // Never guess missing or unclear digits; ask user to repeat
                        const msg = parsed.reason === 'too_many_digits'
                            ? (t('err_mobile_too_many') || 'More than 10 digits were captured. Please repeat clearly.')
                            : parsed.reason === 'invalid_prefix'
                                ? (t('err_mobile_prefix') || 'Indian mobile numbers must be 10 digits starting with 6, 7, 8, or 9.')
                                : parsed.reason === 'unclear_speech'
                                    ? (t('err_mobile_unclear') || 'Some spoken words were unclear. Please speak again clearly.')
                                    : (t('err_mobile_incomplete') || 'I may not have heard exactly 10 digits. Please speak again clearly.');
                        if (onFieldError) onFieldError(msg);
                        setIsConfirmed(false);
                        onConfirmationChange?.(requireConfirmation);
                        setPendingReview({
                            raw,
                            value: '',
                            isError: true,
                            message: `${t('heard_text') || 'Heard speech'}: "${raw}" (${parsed.digits || '0'} · ${formatNumber(parsed.digitCount)}/${formatNumber(10)}) — ${msg}`
                        });
                    }
                    return;
                }

                if (fieldType === 'password') {
                    const parsed = prepareSpokenPassword(raw);
                    if (!parsed.isValid) {
                        const msg = t('err_password_unclear') || 'Some password characters were unclear. Please speak again clearly or type it manually.';
                        if (onFieldError) onFieldError(msg);
                        setIsConfirmed(false);
                        onConfirmationChange?.(requireConfirmation);
                        setPendingReview({
                            raw,
                            value: '',
                            isError: true,
                            message: msg
                        });
                        return;
                    }
                    // Preserve letters, numbers and special characters exactly as spoken
                    onApplyValue(parsed.preserved);
                    if (onFieldError) onFieldError(null);
                    setIsConfirmed(!requireConfirmation);
                    onConfirmationChange?.(requireConfirmation);
                    setPendingReview({
                        raw,
                        value: parsed.preserved,
                        isError: false,
                        message: `${t('recognised_label') || 'Recognised'}: "${parsed.preserved}"`
                    });
                    return;
                }

                if (fieldType === 'name') {
                    const { preserved, suggestedName } = prepareSpokenName(raw);
                    const check = validatePersonName(preserved);
                    onApplyValue(preserved);
                    if (!check.isValid && onFieldError) {
                        onFieldError(t('err_name_invalid') || 'Please provide a valid name using letters only (at least 2 characters).');
                    } else if (check.isValid && onFieldError) {
                        onFieldError(null);
                    }
                    setIsConfirmed(!requireConfirmation && check.isValid);
                    onConfirmationChange?.(requireConfirmation);
                    setPendingReview({
                        raw,
                        value: preserved,
                        suggestedName,
                        isError: !check.isValid,
                        message: `${t('heard_text') || 'Heard speech'}: "${preserved}"`
                    });
                    return;
                }

                const cleaned = normalizeSpokenTextField(raw);
                onApplyValue(cleaned);
                let isInvalid = false;
                if (fieldType === 'location') {
                    const check = validateLocationText(cleaned);
                    isInvalid = !check.isValid;
                    if (isInvalid && onFieldError) onFieldError(t('err_loc_req') || 'Please enter a valid location.');
                } else if (fieldType === 'crop') {
                    const check = validateCropText(cleaned);
                    isInvalid = !check.isValid;
                    if (isInvalid && onFieldError) onFieldError(t('crop_name_required') || 'Crop name is required.');
                }
                if (!isInvalid && onFieldError) onFieldError(null);
                setIsConfirmed(!requireConfirmation && !isInvalid);
                onConfirmationChange?.(requireConfirmation);
                setPendingReview({
                    raw,
                    value: cleaned,
                    isError: isInvalid,
                    message: `${t('heard_text') || 'Heard speech'}: "${cleaned}"`
                });
            },
            {
                continuous: true,
                silenceMs: fieldType === 'phone' ? 4800 : 3500,
                initialWaitMs: 8000
            }
        );
    }, [clearError, fieldType, isListening, onApplyValue, onConfirmationChange, onFieldError, recLang, requireConfirmation, startListening, stopListening, t]);

    const readBack = useCallback(() => {
        const textToRead = value || pendingReview?.value || '';
        if (!textToRead) return;
        speakText(fieldType === 'phone' ? formatDigitsForReadback(textToRead) : textToRead, recLang);
    }, [fieldType, pendingReview, recLang, value]);

    const confirmRecognised = useCallback(() => {
        if (!pendingReview || pendingReview.isError) return;
        setIsConfirmed(true);
        onConfirmationChange?.(false);
        setPendingReview(null);
    }, [onConfirmationChange, pendingReview]);

    const clearPendingConfirmation = useCallback(() => {
        setPendingReview(null);
        setIsConfirmed(false);
        onConfirmationChange?.(false);
    }, [onConfirmationChange]);

    const applySuggestedName = useCallback(() => {
        if (!pendingReview?.suggestedName) return;
        const cleanName = pendingReview.suggestedName;
        onApplyValue(cleanName);
        if (onFieldError) onFieldError(null);
        setPendingReview((prev) => prev
            ? { ...prev, value: cleanName, suggestedName: null, isError: false, message: `${t('heard_text') || 'Heard speech'}: "${cleanName}"` }
            : null);
    }, [onApplyValue, onFieldError, pendingReview, t]);

    const dismissFeedback = useCallback(() => {
        clearError();
        setPendingReview(null);
        setIsConfirmed(false);
        onConfirmationChange?.(false);
    }, [clearError, onConfirmationChange]);

    return {
        isListening,
        status,
        liveText,
        error,
        pendingReview,
        isConfirmed,
        needsConfirmation: Boolean(requireConfirmation && pendingReview && !pendingReview.isError && !isConfirmed),
        toggleListening,
        readBack,
        confirmRecognised,
        clearPendingConfirmation,
        applySuggestedName,
        dismissFeedback
    };
}

export function VoiceFieldButtons({ isListening, value, pendingReview, fieldType = 'text', onToggleListening, onReadBack }) {
    const { t } = useLanguage();
    const showReadBack = fieldType !== 'password' && Boolean(value || pendingReview?.value);
    return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            {showReadBack && (
                <button
                    type="button"
                    onClick={onReadBack}
                    title={t('read_back') || 'Read back'}
                    aria-label={t('read_back') || 'Read back'}
                    style={{
                        padding: '6px',
                        borderRadius: '50%',
                        border: 'none',
                        backgroundColor: 'transparent',
                        color: 'var(--color-green-medium)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                    }}
                >
                    <Volume2 size={16} />
                </button>
            )}
            <button
                type="button"
                onClick={onToggleListening}
                title={isListening ? (t('stop_listening') || 'Stop listening') : (t('start_voice_input') || 'Start voice input')}
                aria-label={isListening ? (t('stop_listening') || 'Stop listening') : (t('start_voice_input') || 'Start voice input')}
                style={{
                    padding: '6px',
                    borderRadius: '50%',
                    border: 'none',
                    backgroundColor: isListening ? '#ffebee' : 'var(--color-green-very-light)',
                    color: isListening ? '#d32f2f' : 'var(--color-green-primary)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'all 0.2s ease'
                }}
            >
                {isListening ? <MicOff size={17} /> : <Mic size={17} />}
            </button>
        </span>
    );
}

export function VoiceFieldBanner({
    isListening,
    status,
    liveText,
    error,
    pendingReview,
    needsConfirmation = false,
    onConfirm,
    onRetry,
    onApplySuggestedName,
    onDismiss
}) {
    const { t } = useLanguage();
    if (!isListening && !error && !pendingReview) return null;

    const isError = Boolean(error || pendingReview?.isError);
    return (
        <div
            role={isError ? 'alert' : 'status'}
            style={{
                marginTop: '6px',
                padding: '8px 10px',
                borderRadius: '8px',
                fontSize: '0.8rem',
                fontWeight: 600,
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '6px',
                backgroundColor: isError ? '#FFEBEE' : '#EAF7ED',
                color: isError ? '#C62828' : 'var(--color-green-deep)',
                border: `1px solid ${isError ? '#FFCDD2' : 'var(--color-green-light)'}`
            }}
        >
            <span>
                {isListening
                    ? `${status === 'processing' ? (t('voice_processing') || 'Finalizing speech...') : (t('listening') || 'Listening...')}${liveText ? ` "${liveText}"` : ''}`
                    : error || pendingReview?.message}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                {needsConfirmation && onConfirm && (
                    <button
                        type="button"
                        onClick={onConfirm}
                        style={{
                            border: 'none',
                            backgroundColor: 'var(--color-green-deep)',
                            color: 'var(--color-white)',
                            borderRadius: '999px',
                            padding: '3px 10px',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                        }}
                    >
                        <Check size={13} /> {t('confirm_btn') || 'Confirm'}
                    </button>
                )}
                {!isListening && (isError || needsConfirmation) && onRetry && (
                    <button
                        type="button"
                        onClick={onRetry}
                        style={{
                            border: '1px solid currentColor',
                            backgroundColor: 'var(--color-white)',
                            color: 'inherit',
                            borderRadius: '999px',
                            padding: '2px 9px',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                        }}
                    >
                        <RefreshCw size={12} /> {t('speak_again') || 'Speak Again'}
                    </button>
                )}
                {pendingReview?.suggestedName && (
                    <button
                        type="button"
                        onClick={onApplySuggestedName}
                        style={{
                            border: '1px solid var(--color-green-primary)',
                            backgroundColor: 'var(--color-white)',
                            color: 'var(--color-green-deep)',
                            borderRadius: '999px',
                            padding: '2px 8px',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            cursor: 'pointer'
                        }}
                    >
                        {t('use_clean_name') || 'Use clean name'}: {pendingReview.suggestedName}
                    </button>
                )}
                {!isListening && (
                    <button
                        type="button"
                        onClick={onDismiss}
                        aria-label={t('close') || 'Close'}
                        style={{ border: 'none', background: 'transparent', color: 'inherit', fontWeight: 800, cursor: 'pointer', padding: '0 4px' }}
                    >
                        ×
                    </button>
                )}
            </span>
        </div>
    );
}

/**
 * Drop-in text/tel input with inline microphone capture, read-back, and review banner.
 */
export function VoiceEnabledInput({
    fieldType = 'text',
    value = '',
    onChangeValue,
    onFieldError,
    overrideLang = null,
    style = {},
    rightPadding = 76,
    ...inputProps
}) {
    const voice = useVoiceField({
        fieldType,
        value,
        onApplyValue: onChangeValue,
        onFieldError,
        overrideLang
    });

    return (
        <div style={{ width: '100%' }}>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <input
                    {...inputProps}
                    value={value}
                    onChange={(e) => {
                        voice.clearPendingConfirmation();
                        onChangeValue(e.target.value);
                    }}
                    style={{
                        ...style,
                        paddingRight: `${rightPadding}px`
                    }}
                />
                <div style={{ position: 'absolute', right: '10px', display: 'flex', alignItems: 'center' }}>
                    <VoiceFieldButtons
                        isListening={voice.isListening}
                        value={value}
                        pendingReview={voice.pendingReview}
                        fieldType={fieldType}
                        onToggleListening={voice.toggleListening}
                        onReadBack={voice.readBack}
                    />
                </div>
            </div>
            <VoiceFieldBanner
                isListening={voice.isListening}
                status={voice.status}
                liveText={voice.liveText}
                error={voice.error}
                pendingReview={voice.pendingReview}
                needsConfirmation={voice.needsConfirmation}
                onConfirm={voice.confirmRecognised}
                onRetry={voice.toggleListening}
                onApplySuggestedName={voice.applySuggestedName}
                onDismiss={voice.dismissFeedback}
            />
        </div>
    );
}
