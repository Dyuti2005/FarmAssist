import React, { useState, useRef, useEffect } from 'react';
import { ArrowLeft, Sparkles, Send, Mic, MicOff, Bot, Volume2, Square, RotateCcw, AlertCircle } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { useVoiceInput } from '../../hooks/useVoiceInput';
import { useSpeechSynthesis } from '../../hooks/useSpeechSynthesis';
import { useAiChat } from '../../hooks/useAiChat';

export default function AiChatWorkspace({
    backTo,
    backLabel,
    title,
    subtitle,
    howItWorksTitle,
    howItWorksDesc,
    defaultChatTitle,
    newChatTitlePrefix,
    initialGreeting,
    suggestedQuestions = [],
    thinkingText,
    placeholder,
    embedded = false
}) {
    const { t, formatDigits } = useLanguage();
    const location = useLocation();
    const navigate = useNavigate();
    const [msgInput, setMsgInput] = useState('');
    const messagesEndRef = useRef(null);
    const originalInputRef = useRef('');

    useEffect(() => {
        const voiceDraft = location.state?.voiceDraft;
        if (typeof voiceDraft !== 'string' || !voiceDraft.trim()) return;
        setMsgInput(voiceDraft.trim());
        navigate(`${location.pathname}${location.search}${location.hash}`, { replace: true, state: null });
    }, [location.hash, location.pathname, location.search, location.state, navigate]);

    const {
        conversations,
        activeConvId,
        messages,
        chatLang,
        loadingHistory,
        sending,
        sendError,
        loadError,
        loadConversation,
        startNewChat,
        deleteConversation,
        updateLanguage,
        sendMessage,
        retryLastMessage
    } = useAiChat({ defaultChatTitle, newChatTitlePrefix });

    const { isListening, error: voiceError, startListening, stopListening } = useVoiceInput();
    const { isSpeaking, activeMessageId, error: speechError, speak, stopSpeech, clearError } = useSpeechSynthesis();

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages, sending, sendError]);

    const handleSelectConversation = (id) => {
        stopSpeech();
        loadConversation(id);
    };

    const toggleListening = () => {
        if (isListening) {
            stopListening();
            return;
        }
        originalInputRef.current = msgInput.trim();
        startListening(
            (finalTranscript, interimTranscript) => {
                const currentStr = `${finalTranscript} ${interimTranscript}`.trim();
                if (currentStr) {
                    const space = originalInputRef.current ? ' ' : '';
                    setMsgInput(originalInputRef.current + space + currentStr);
                }
            },
            chatLang,
            (completeTranscript) => {
                const currentStr = completeTranscript.trim();
                if (currentStr) {
                    const space = originalInputRef.current ? ' ' : '';
                    setMsgInput(originalInputRef.current + space + currentStr);
                }
            }
        );
    };

    const handleSend = async (forcedText = null) => {
        const text = forcedText !== null ? forcedText : msgInput;
        if (!text.trim() || sending) return;
        if (forcedText === null) setMsgInput('');
        await sendMessage(text);
    };

    const outerStyle = embedded
        ? { paddingBottom: '40px', width: '100%', display: 'flex', flexDirection: 'column', boxSizing: 'border-box' }
        : { padding: '0 40px 100px', minHeight: '100vh', backgroundColor: 'var(--color-bg-lightest)', width: '100%', maxWidth: '1250px', margin: '0 auto', display: 'flex', flexDirection: 'column', boxSizing: 'border-box' };

    const displayMessages = messages.length > 0
        ? messages
        : (!loadingHistory && initialGreeting ? [{ id: 'initial-greeting', sender: 'assistant', text: initialGreeting, time: '' }] : []);

    return (
        <div style={outerStyle}>
            {/* Header */}
            <div style={{ marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '20px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {backTo && (
                        <Link to={backTo} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: 'var(--color-green-dark)', textDecoration: 'none', fontWeight: 700, fontSize: '0.95rem' }}>
                            <ArrowLeft size={18} /> {backLabel}
                        </Link>
                    )}
                    <div>
                        <h1 style={{ color: 'var(--color-green-deep)', fontSize: '2.1rem', fontWeight: 900, letterSpacing: '-0.02em', display: 'flex', alignItems: 'center', gap: '12px', margin: '0 0 4px 0' }}>
                            {title} <Sparkles size={24} color="var(--color-green-primary)" />
                        </h1>
                        <p style={{ color: 'var(--color-green-dark)', fontSize: '1.05rem', fontWeight: 500, margin: 0, maxWidth: '640px', lineHeight: 1.5 }}>
                            {subtitle}
                        </p>
                    </div>
                </div>
            </div>

            <style>{`
                .ai-chat-grid {
                    display: grid;
                    grid-template-columns: minmax(280px, 1fr) minmax(0, 2.4fr);
                    gap: 32px;
                    flex: 1;
                    align-items: start;
                }
                @media (max-width: 960px) {
                    .ai-chat-grid {
                        grid-template-columns: 1fr;
                    }
                }
            `}</style>
            <div className="ai-chat-grid">
                {/* Left Sidebar */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                    <div style={{ backgroundColor: 'var(--color-white)', padding: '28px', borderRadius: '24px', border: '1px solid var(--color-green-very-light)', boxShadow: '0 4px 16px rgba(0,0,0,0.02)' }}>
                        <h3 style={{ color: 'var(--color-green-deep)', fontSize: '1.2rem', fontWeight: 800, margin: '0 0 12px 0' }}>{howItWorksTitle}</h3>
                        <p style={{ color: 'var(--color-green-dark)', fontSize: '1rem', lineHeight: 1.6, fontWeight: 500, margin: 0 }}>
                            {howItWorksDesc}
                        </p>
                    </div>

                    <div style={{ backgroundColor: 'var(--color-white)', padding: '28px', borderRadius: '24px', border: '1px solid var(--color-green-very-light)', boxShadow: '0 4px 16px rgba(0,0,0,0.02)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', gap: '8px' }}>
                            <h3 style={{ color: 'var(--color-green-deep)', fontSize: '1.2rem', fontWeight: 800, margin: 0 }}>{t('recent_chats') || 'Recent Chats'}</h3>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <select
                                    aria-label={t('language_label') || 'Language'}
                                    value={chatLang}
                                    onChange={(e) => updateLanguage(e.target.value)}
                                    style={{ padding: '4px 8px', borderRadius: '8px', border: '1px solid var(--color-green-very-light)', fontSize: '0.8rem', color: 'var(--color-green-dark)', backgroundColor: 'var(--color-bg-lightest)', outline: 'none', cursor: 'pointer' }}
                                >
                                    <option value="en">English</option>
                                    <option value="kn">ಕನ್ನಡ</option>
                                    <option value="hi">हिन्दी</option>
                                </select>
                                <button
                                    type="button"
                                    onClick={() => { stopSpeech(); startNewChat(); }}
                                    style={{ border: 'none', background: 'transparent', color: 'var(--color-green-primary)', fontWeight: 700, cursor: 'pointer', fontSize: '0.9rem' }}
                                >
                                    + {t('new_chat') || 'New'}
                                </button>
                            </div>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '200px', overflowY: 'auto', paddingRight: '4px' }}>
                            {conversations.map((c) => (
                                <div
                                    key={c.id}
                                    onClick={() => handleSelectConversation(c.id)}
                                    style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        padding: '12px 16px',
                                        borderRadius: '12px',
                                        backgroundColor: activeConvId === c.id ? 'var(--color-green-primary)' : 'var(--color-bg-lightest)',
                                        color: activeConvId === c.id ? 'white' : 'var(--color-green-dark)',
                                        cursor: 'pointer',
                                        transition: 'all 0.2s',
                                        border: '1px solid var(--color-green-very-light)'
                                    }}
                                >
                                    <div style={{ flex: 1, fontWeight: 600, fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
                                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{formatDigits(c.title)}</span>
                                        <span style={{ fontSize: '0.65rem', padding: '2px 6px', backgroundColor: 'rgba(0,0,0,0.1)', borderRadius: '4px', flexShrink: 0 }}>
                                            {c.language ? c.language.toUpperCase() : 'EN'}
                                        </span>
                                    </div>
                                    <button
                                        type="button"
                                        aria-label={t('delete_chat') || 'Delete chat'}
                                        title={t('delete_chat') || 'Delete chat'}
                                        onClick={(e) => { e.stopPropagation(); deleteConversation(c.id); }}
                                        style={{ background: 'transparent', border: 'none', color: activeConvId === c.id ? 'rgba(255,255,255,0.85)' : '#D32F2F', cursor: 'pointer', padding: '4px', fontSize: '1.1rem', lineHeight: 1 }}
                                    >
                                        ×
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div style={{ backgroundColor: 'var(--color-white)', padding: '28px', borderRadius: '24px', border: '1px solid var(--color-green-very-light)', boxShadow: '0 4px 16px rgba(0,0,0,0.02)' }}>
                        <h3 style={{ color: 'var(--color-green-deep)', fontSize: '1.2rem', fontWeight: 800, margin: '0 0 16px 0' }}>{t('suggested_questions') || 'Suggested Questions'}</h3>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            {suggestedQuestions.map((q, i) => (
                                <button
                                    key={i}
                                    type="button"
                                    onClick={() => handleSend(q)}
                                    disabled={sending}
                                    style={{
                                        textAlign: 'left',
                                        backgroundColor: 'var(--color-bg-lightest)',
                                        border: '1px solid var(--color-green-very-light)',
                                        color: 'var(--color-green-primary)',
                                        padding: '14px 18px',
                                        borderRadius: '16px',
                                        fontSize: '0.98rem',
                                        fontWeight: 700,
                                        cursor: sending ? 'not-allowed' : 'pointer',
                                        transition: 'all 0.2s',
                                        width: '100%',
                                        lineHeight: 1.4,
                                        opacity: sending ? 0.6 : 1
                                    }}
                                >
                                    "{q}"
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Right Column: Chat Container */}
                <div style={{ backgroundColor: 'var(--color-white)', borderRadius: '24px', border: '1px solid var(--color-green-very-light)', display: 'flex', flexDirection: 'column', overflow: 'hidden', boxShadow: '0 4px 16px rgba(0,0,0,0.02)', height: '700px' }}>
                    <div style={{ flex: 1, padding: '28px 28px 16px 28px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
                        {loadError && (
                            <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: '10px', backgroundColor: '#FFEBEE', color: '#B71C1C', padding: '12px 16px', borderRadius: '12px', fontSize: '0.9rem', fontWeight: 600 }}>
                                <AlertCircle size={18} />
                                <span>{loadError}</span>
                            </div>
                        )}

                        {loadingHistory ? (
                            <div role="status" style={{ color: 'var(--color-green-medium)', fontStyle: 'italic', fontWeight: 600, padding: '12px 0' }}>
                                {t('loading_messages') || 'Loading conversation...'}
                            </div>
                        ) : (
                            displayMessages.map((msg, index) => {
                                const isUser = msg.sender === 'farmer' || msg.sender === 'user';
                                const msgKey = msg.id || index;
                                return (
                                    <div key={msgKey} style={{ display: 'flex', flexDirection: 'column', alignItems: isUser ? 'flex-end' : 'flex-start' }}>
                                        <div style={{ display: 'flex', alignItems: 'flex-end', gap: '12px', maxWidth: '85%', flexDirection: isUser ? 'row-reverse' : 'row' }}>
                                            {!isUser && (
                                                <div style={{ width: '36px', height: '36px', borderRadius: '50%', backgroundColor: 'var(--color-green-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginBottom: '18px' }}>
                                                    <Bot size={20} color="white" />
                                                </div>
                                            )}
                                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: isUser ? 'flex-end' : 'flex-start' }}>
                                                <div style={{
                                                    backgroundColor: isUser ? 'var(--color-green-primary)' : 'var(--color-bg-lightest)',
                                                    color: isUser ? 'var(--color-white)' : 'var(--color-green-deep)',
                                                    padding: '16px 20px',
                                                    borderRadius: '20px',
                                                    borderBottomRightRadius: isUser ? '4px' : '20px',
                                                    borderBottomLeftRadius: !isUser ? '4px' : '20px',
                                                    fontSize: '1.02rem',
                                                    lineHeight: 1.55,
                                                    fontWeight: 500,
                                                    whiteSpace: 'pre-wrap',
                                                    boxShadow: '0 2px 4px rgba(0,0,0,0.03)'
                                                }}>
                                                    {formatDigits(msg.text)}
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--color-green-medium)', fontSize: '0.8rem', fontWeight: 600, marginTop: '8px', padding: '0 4px' }}>
                                                    {formatDigits(msg.time)}
                                                    {!isUser && msg.id !== 'initial-greeting' && (
                                                        <button
                                                            type="button"
                                                            aria-label={isSpeaking && activeMessageId === msgKey ? (t('stop_speaking') || 'Stop speaking') : (t('listen') || 'Listen')}
                                                            onClick={() => {
                                                                if (isSpeaking && activeMessageId === msgKey) stopSpeech();
                                                                else speak(msg.text, chatLang, msgKey);
                                                            }}
                                                            style={{ background: 'transparent', border: 'none', color: (isSpeaking && activeMessageId === msgKey) ? '#D32F2F' : 'var(--color-green-primary)', cursor: 'pointer', padding: '2px', display: 'flex' }}
                                                        >
                                                            {(isSpeaking && activeMessageId === msgKey) ? <Square size={14} fill="currentColor" /> : <Volume2 size={16} />}
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })
                        )}

                        {sending && (
                            <div role="status" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                                <div style={{ display: 'flex', alignItems: 'flex-end', gap: '12px', maxWidth: '85%', flexDirection: 'row' }}>
                                    <div style={{ width: '36px', height: '36px', borderRadius: '50%', backgroundColor: 'var(--color-green-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginBottom: '4px' }}>
                                        <Bot size={20} color="white" />
                                    </div>
                                    <div style={{ backgroundColor: 'var(--color-bg-lightest)', color: 'var(--color-green-medium)', padding: '16px 20px', borderRadius: '20px', borderBottomLeftRadius: '4px', fontSize: '1rem', fontStyle: 'italic', fontWeight: 500 }}>
                                        {thinkingText}
                                    </div>
                                </div>
                            </div>
                        )}

                        {sendError && !sending && (
                            <div role="alert" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', backgroundColor: '#FFEBEE', color: '#B71C1C', padding: '14px 18px', borderRadius: '14px', border: '1px solid #FFCDD2', fontSize: '0.92rem', fontWeight: 600 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                    <AlertCircle size={18} style={{ flexShrink: 0 }} />
                                    <span>{sendError.message}</span>
                                </div>
                                <button
                                    type="button"
                                    onClick={retryLastMessage}
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', backgroundColor: '#B71C1C', color: 'white', border: 'none', borderRadius: '10px', padding: '8px 14px', fontWeight: 700, cursor: 'pointer', flexShrink: 0 }}
                                >
                                    <RotateCcw size={14} /> {t('retry_send') || 'Retry'}
                                </button>
                            </div>
                        )}

                        <div ref={messagesEndRef} />
                    </div>

                    {(voiceError || speechError) && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#FFEBEE', color: '#D32F2F', padding: '8px 28px', fontSize: '0.85rem', fontWeight: 600, borderTop: '1px solid #FFCDD2' }}>
                            <span>{voiceError || speechError}</span>
                            {speechError && <button type="button" aria-label={t('close') || 'Close'} onClick={clearError} style={{ background: 'transparent', border: 'none', color: '#D32F2F', cursor: 'pointer' }}>×</button>}
                        </div>
                    )}

                    {/* Chat Input */}
                    <div style={{ padding: '20px 28px', borderTop: '1px solid var(--color-green-very-light)', backgroundColor: 'var(--color-white)', display: 'flex', alignItems: 'center', gap: '16px' }}>
                        <button
                            type="button"
                            onClick={toggleListening}
                            aria-label={isListening ? (t('stop_listening') || 'Stop listening') : (t('start_voice_input') || 'Start voice input')}
                            style={{ background: isListening ? 'rgba(211, 47, 47, 0.1)' : 'var(--color-bg-lightest)', border: isListening ? '1px solid #D32F2F' : '1px solid var(--color-green-very-light)', padding: '12px', borderRadius: '50%', cursor: 'pointer', color: isListening ? '#D32F2F' : 'var(--color-green-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.3s' }}
                        >
                            {isListening ? <MicOff size={22} /> : <Mic size={22} />}
                        </button>

                        <input
                            type="text"
                            placeholder={isListening ? (t('listening') || 'Listening...') : placeholder}
                            value={msgInput}
                            onChange={(e) => setMsgInput(e.target.value)}
                            disabled={sending}
                            style={{ flex: 1, padding: '16px 24px', backgroundColor: 'var(--color-bg-lightest)', border: '1px solid var(--color-green-very-light)', borderRadius: '30px', fontSize: '1.02rem', color: 'var(--color-green-deep)', outline: 'none', opacity: sending ? 0.6 : 1 }}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    handleSend();
                                    stopListening();
                                }
                            }}
                        />

                        <button
                            type="button"
                            onClick={() => { handleSend(); stopListening(); }}
                            disabled={sending || !msgInput.trim()}
                            aria-label={t('send_message') || 'Send message'}
                            style={{ backgroundColor: (sending || !msgInput.trim()) ? 'var(--color-green-medium)' : 'var(--color-green-primary)', border: 'none', width: '56px', height: '56px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: (sending || !msgInput.trim()) ? 'not-allowed' : 'pointer', flexShrink: 0, boxShadow: '0 4px 12px rgba(22, 138, 74, 0.2)', transition: 'background-color 0.2s' }}
                        >
                            <Send size={22} color="white" style={{ marginLeft: '4px' }} />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
