import { useState, useEffect, useCallback, useRef } from 'react';
import { API_BASE_URL } from '../services/apiConfig.js';
import { useLanguage } from '../context/LanguageContext';
import { getDateLocale } from '../utils/i18nHelpers';

const formatTime = (value, lang) => new Date(value).toLocaleTimeString(getDateLocale(lang), { hour: '2-digit', minute: '2-digit' });

export function useAiChat({ defaultChatTitle = 'New Conversation', newChatTitlePrefix = 'Chat' } = {}) {
    const { lang, t } = useLanguage();
    const [conversations, setConversations] = useState([]);
    const [activeConvId, setActiveConvId] = useState(null);
    const [messages, setMessages] = useState([]);
    const [chatLang, setChatLang] = useState(lang);
    const [loadingHistory, setLoadingHistory] = useState(false);
    const [sending, setSending] = useState(false);
    const [sendError, setSendError] = useState(null);
    const [loadError, setLoadError] = useState(null);

    const activeConvIdRef = useRef(activeConvId);
    activeConvIdRef.current = activeConvId;

    const getAuthHeaders = (includeJson = false) => {
        const token = localStorage.getItem('fc_token');
        return {
            Authorization: `Bearer ${token}`,
            ...(includeJson ? { 'Content-Type': 'application/json' } : {})
        };
    };

    const loadConversation = useCallback(async (id) => {
        if (!id) return;
        setLoadingHistory(true);
        setLoadError(null);
        setSendError(null);
        setActiveConvId(id);

        try {
            const res = await fetch(`${API_BASE_URL}/api/ai/conversations/${id}/messages`, {
                headers: getAuthHeaders()
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.message || t('ai_error') || 'Failed to load conversation.');
            }
            setMessages((data.messages || []).map((m) => ({
                id: m.id,
                sender: m.sender.toLowerCase(),
                text: m.content,
                time: formatTime(m.createdAt, lang)
            })));
        } catch (err) {
            console.error('Load conversation error:', err);
            setLoadError(err.message || t('ai_network_error') || 'Failed to load conversation.');
        } finally {
            setLoadingHistory(false);
        }
    }, [t, lang]);

    const createConversation = useCallback(async ({ title, language } = {}) => {
        const targetLang = ['en', 'kn', 'hi'].includes(language) ? language : chatLang;
        const res = await fetch(`${API_BASE_URL}/api/ai/conversations`, {
            method: 'POST',
            headers: getAuthHeaders(true),
            body: JSON.stringify({
                title: title || defaultChatTitle,
                language: targetLang
            })
        });
        const data = await res.json();
        if (!res.ok || !data.success || !data.conversation) {
            throw new Error(data.message || 'Failed to create conversation.');
        }
        setConversations((prev) => [data.conversation, ...prev]);
        setActiveConvId(data.conversation.id);
        setMessages([]);
        setSendError(null);
        setLoadError(null);
        return data.conversation;
    }, [chatLang, defaultChatTitle]);

    const updateLanguage = useCallback(async (nextLang) => {
        if (!['en', 'kn', 'hi'].includes(nextLang)) return;
        setChatLang(nextLang);
        const convId = activeConvIdRef.current;
        if (!convId) return;

        try {
            const res = await fetch(`${API_BASE_URL}/api/ai/conversations/${convId}/language`, {
                method: 'PUT',
                headers: getAuthHeaders(true),
                body: JSON.stringify({ language: nextLang })
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.message || t('ai_error') || 'Failed to update conversation language.');
            }
            setMessages((data.messages || []).map((m) => ({
                id: m.id,
                sender: m.sender.toLowerCase(),
                text: m.content,
                time: formatTime(m.createdAt, nextLang)
            })));
            setConversations((prev) => prev.map((c) => (c.id === convId ? { ...c, language: nextLang } : c)));
            setLoadError(null);
        } catch (err) {
            console.error('Language sync error:', err);
            setLoadError(err.message || t('ai_network_error') || 'Failed to update conversation language.');
        }
    }, [t]);

    // Sync active chat language whenever global app language changes
    useEffect(() => {
        if (activeConvId && !loadingHistory) updateLanguage(lang);
    }, [lang, activeConvId, loadingHistory, updateLanguage]);

    useEffect(() => {
        let cancelled = false;
        const initConversations = async () => {
            setLoadingHistory(true);
            setLoadError(null);
            try {
                const res = await fetch(`${API_BASE_URL}/api/ai/conversations`, {
                    headers: getAuthHeaders()
                });
                const data = await res.json();
                if (!res.ok || !data.success) {
                    throw new Error(data.message || 'Failed to load conversations.');
                }
                if (cancelled) return;

                const list = data.conversations || [];
                setConversations(list);

                if (list.length > 0) {
                    await loadConversation(list[0].id);
                } else {
                    await createConversation({ title: defaultChatTitle, language: lang });
                    setLoadingHistory(false);
                }
            } catch (err) {
                if (!cancelled) {
                    console.error('Init conversations error:', err);
                    setLoadError(err.message || t('ai_network_error') || 'Network error loading assistant.');
                    setLoadingHistory(false);
                }
            }
        };

        initConversations();
        return () => {
            cancelled = true;
        };
    }, []);

    const startNewChat = useCallback(async () => {
        try {
            setLoadError(null);
            await createConversation({
                title: `${newChatTitlePrefix} ${new Date().toLocaleDateString(getDateLocale(lang))}`,
                language: chatLang
            });
        } catch (err) {
            setLoadError(err.message || t('ai_network_error') || 'Could not start new conversation.');
        }
    }, [createConversation, newChatTitlePrefix, chatLang, t]);

    const deleteConversation = useCallback(async (id) => {
        try {
            const res = await fetch(`${API_BASE_URL}/api/ai/conversations/${id}`, {
                method: 'DELETE',
                headers: getAuthHeaders()
            });
            if (!res.ok) return;

            setConversations((prev) => {
                const remaining = prev.filter((c) => c.id !== id);
                if (activeConvIdRef.current === id) {
                    if (remaining.length > 0) {
                        loadConversation(remaining[0].id);
                    } else {
                        setActiveConvId(null);
                        setMessages([]);
                        setSendError(null);
                    }
                }
                return remaining;
            });
        } catch (err) {
            console.error('Delete conversation error:', err);
        }
    }, [loadConversation]);

    const sendMessage = useCallback(async (rawText, { isRetry = false } = {}) => {
        const textToSubmit = typeof rawText === 'string' ? rawText.trim() : '';
        if (!textToSubmit || sending) return false;

        setSendError(null);
        if (!isRetry) {
            setMessages((prev) => [
                ...prev,
                { sender: 'user', text: textToSubmit, time: formatTime(new Date(), lang) }
            ]);
        }

        setSending(true);
        try {
            let convId = activeConvIdRef.current;
            if (!convId) {
                const conv = await createConversation({ title: defaultChatTitle, language: chatLang });
                convId = conv.id;
            }

            const res = await fetch(`${API_BASE_URL}/api/ai/conversations/${convId}/messages`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({ message: textToSubmit, language: chatLang })
            });

            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success || !data.reply) {
                throw new Error(data.message || t('ai_error') || 'Failed to get response from AI assistant.');
            }

            setMessages((prev) => {
                const updated = [...prev];
                for (let index = updated.length - 1; index >= 0; index -= 1) {
                    if (updated[index].sender === 'user' && !updated[index].id) {
                        updated[index] = {
                            ...updated[index],
                            id: data.userMessageObj?.id,
                            text: data.userMessageObj?.content || updated[index].text,
                            time: formatTime(data.userMessageObj?.createdAt || new Date(), lang)
                        };
                        break;
                    }
                }
                return [
                    ...updated,
                    {
                        id: data.messageObj?.id,
                        sender: 'assistant',
                        text: data.reply,
                        time: formatTime(data.messageObj?.createdAt || new Date(), lang)
                    }
                ];
            });

            setConversations((prev) => {
                const target = prev.find((c) => c.id === convId);
                if (!target) return prev;
                const updated = { ...target, language: chatLang, updatedAt: new Date().toISOString() };
                return [updated, ...prev.filter((c) => c.id !== convId)];
            });

            return true;
        } catch (err) {
            console.error('AI Send error:', err);
            setSendError({
                message: err.message || t('ai_network_error') || 'Network error occurred while reaching the assistant.',
                textToRetry: textToSubmit
            });
            return false;
        } finally {
            setSending(false);
        }
    }, [sending, chatLang, createConversation, defaultChatTitle, t, lang]);

    const retryLastMessage = useCallback(() => {
        if (!sendError?.textToRetry || sending) return;
        return sendMessage(sendError.textToRetry, { isRetry: true });
    }, [sendError, sending, sendMessage]);

    return {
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
    };
}
