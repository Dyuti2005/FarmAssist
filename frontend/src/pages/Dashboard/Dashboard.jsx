import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mic, ArrowRight, Sun, Leaf, ShoppingBag, ShieldCheck, ShoppingCart, Activity, MapPin, Bell, User, Plus } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { API_BASE_URL } from '../../services/apiConfig.js';
import { formatFarmSize } from '../../utils/farmSize.js';
import { translateCropName } from '../../utils/textTranslator.js';
import { useVoiceInput } from '../../hooks/useVoiceInput';
import { getDateLocale } from '../../utils/i18nHelpers';

const formatNotificationDate = (value, language) => {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    return date.toLocaleDateString(
        getDateLocale(language),
        { day: '2-digit', month: 'short', year: 'numeric' }
    );
};

export default function Dashboard() {
    const { t, lang, formatNumber, formatMetric, formatDigits } = useLanguage();
    const navigate = useNavigate();
    const { isListening, error: voiceError, clearError, startListening, stopListening } = useVoiceInput();

    const [farmerData, setFarmerData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [notificationsOpen, setNotificationsOpen] = useState(false);
    const notificationsRef = useRef(null);

    useEffect(() => {
        const controller = new AbortController();
        const fetchData = async () => {
            try {
                const token = localStorage.getItem('fc_token');
                if (!token) {
                    setLoading(false);
                    return;
                }
                const requestOptions = {
                    headers: { 'Authorization': `Bearer ${token}` },
                    signal: controller.signal
                };
                const [pRes, cRes] = await Promise.all([
                    fetch(`${API_BASE_URL}/api/farmers/me`, requestOptions),
                    fetch(`${API_BASE_URL}/api/crops`, requestOptions)
                ]);
                if (!pRes.ok || !cRes.ok) {
                    throw new Error(`Farmer profile or crops request failed (${pRes.status}, ${cRes.status}).`);
                }
                const [profile, crops] = await Promise.all([pRes.json(), cRes.json()]);
                if (controller.signal.aborted) return;

                setFarmerData({ profile, crops, insight: null });
                setLoading(false);

                if (crops.length > 0) {
                    try {
                        const iRes = await fetch(`${API_BASE_URL}/api/digital-twin/${crops[0].id}/insights`, requestOptions);
                        if (!iRes.ok) throw new Error(`Farm insights request failed (${iRes.status}).`);
                        const iData = await iRes.json();
                        const insight = iData.success
                            ? iData.insights?.find((item) => item.type !== 'info')?.message || null
                            : null;
                        if (!controller.signal.aborted) {
                            setFarmerData((currentData) => currentData ? { ...currentData, insight } : currentData);
                        }
                    } catch (error) {
                        if (error.name !== 'AbortError') console.error('Could not load farm insights:', error);
                    }
                }
            } catch (error) {
                if (error.name !== 'AbortError') console.error('Could not load farmer dashboard:', error);
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        };
        fetchData();
        return () => controller.abort();
    }, []);

    useEffect(() => {
        if (!notificationsOpen) return undefined;
        const handlePointerDown = (event) => {
            if (!notificationsRef.current?.contains(event.target)) setNotificationsOpen(false);
        };
        const handleKeyDown = (event) => {
            if (event.key === 'Escape') setNotificationsOpen(false);
        };
        document.addEventListener('pointerdown', handlePointerDown);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('pointerdown', handlePointerDown);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [notificationsOpen]);

    if (loading) return (
        <div className="farmer-loading-skeleton dashboard-loading" role="status" aria-label={t('loading_dashboard')}>
            <div className="skeleton-heading" />
            <div className="skeleton-summary-grid">{Array.from({ length: 4 }, (_, index) => <div className="skeleton-card" key={index} />)}</div>
            <div className="skeleton-content-grid"><div className="skeleton-panel" /><div className="skeleton-panel" /></div>
            <span className="visually-hidden">{t('loading_dashboard') || 'Loading dashboard...'}</span>
        </div>
    );

    const farmerName = farmerData?.profile?.user?.name?.trim();
    const activeCrop = farmerData?.crops?.[0];
    const primaryCrop = activeCrop?.cropName ? translateCropName(activeCrop.cropName, lang) : t('crop_empty_title');
    const stageLabel = activeCrop?.status ? t(`stage_${activeCrop.status.toLowerCase()}`) || activeCrop.status : t('data_not_available');
    const farmSize = formatFarmSize(farmerData?.profile?.farmSize, t('acres') || 'acres', formatMetric);
    const notificationItems = [];
    if (farmerData?.insight) {
        notificationItems.push({
            id: 'farm-insight',
            title: t('todays_insight'),
            message: farmerData.insight
        });
    }
    for (const crop of farmerData?.crops || []) {
        const details = [];
        if (crop.status) {
            details.push(`${t('growth_stage')}: ${t(`stage_${crop.status.toLowerCase()}`) || crop.status}`);
        }
        const harvestDate = formatNotificationDate(crop.expectedHarvestDate, lang);
        if (harvestDate) details.push(`${t('expected_harvest_date')}: ${harvestDate}`);
        if (details.length) {
            notificationItems.push({
                id: `crop-${crop.id}`,
                title: translateCropName(crop.cropName, lang),
                message: details.join(' · ')
            });
        }
        if (notificationItems.length >= 5) break;
    }

    const handleMicClick = () => {
        if (isListening) {
            stopListening();
            return;
        }
        clearError();
        startListening(null, lang, (transcript) => {
            const voiceDraft = transcript.trim();
            if (voiceDraft) navigate('/assistant', { state: { voiceDraft } });
        });
    };

    return (
        <div className="farmer-dashboard-page" style={{ width: '100%', maxWidth: '1280px', margin: '0 auto', padding: '0 24px 32px', boxSizing: 'border-box' }}>

            {/* 1. HEADER */}
            <header className="farmer-dashboard-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
                <div>
                    <h1 style={{ color: 'var(--color-green-deep)', fontSize: '1.6rem', fontWeight: 800 }}>Welcome{farmerName ? `, ${farmerName}` : ''}</h1>
                    <p style={{ color: 'var(--color-green-dark)', fontSize: '0.95rem', fontWeight: 500, marginTop: '4px' }}>{t('farm_overview_subtitle')}</p>
                </div>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                    <button
                        type="button"
                        onClick={handleMicClick}
                        title={voiceError || (isListening ? (t('stop_listening') || 'Stop listening') : (t('start_voice_input') || 'Start voice input'))}
                        aria-label={voiceError || (isListening ? (t('stop_listening') || 'Stop listening') : (t('start_voice_input') || 'Start voice input'))}
                        aria-pressed={isListening}
                        style={{ backgroundColor: 'var(--color-white)', padding: '10px', borderRadius: '50%', boxShadow: '0 2px 8px rgba(0,0,0,0.03)', border: '1px solid var(--color-green-very-light)', display: 'flex', cursor: 'pointer' }}
                    >
                        <Mic color={isListening ? '#f44336' : 'var(--color-green-primary)'} size={22} />
                    </button>
                    <div ref={notificationsRef} style={{ position: 'relative' }}>
                        <button
                            type="button"
                            onClick={() => setNotificationsOpen((open) => !open)}
                            title={t('dashboard_notifications')}
                            aria-label={t('dashboard_notifications')}
                            aria-expanded={notificationsOpen}
                            aria-controls="farmer-notifications-panel"
                            style={{ backgroundColor: 'var(--color-white)', padding: '10px', borderRadius: '50%', boxShadow: '0 2px 8px rgba(0,0,0,0.03)', border: '1px solid var(--color-green-very-light)', display: 'flex', cursor: 'pointer' }}
                        >
                            <Bell color="var(--color-green-primary)" size={22} />
                        </button>
                        {notificationsOpen && (
                            <section
                                id="farmer-notifications-panel"
                                role="region"
                                aria-label={t('dashboard_notifications')}
                                style={{ position: 'absolute', top: 'calc(100% + 10px)', right: 0, zIndex: 110, width: 'min(340px, calc(100vw - 32px))', maxHeight: '360px', overflowY: 'auto', padding: '16px', background: 'var(--color-white)', border: '1px solid var(--color-green-very-light)', borderRadius: '16px', boxShadow: '0 12px 32px rgba(0, 60, 30, .16)' }}
                            >
                                <h2 style={{ margin: '0 0 12px', color: 'var(--color-green-deep)', fontSize: '1rem' }}>
                                    {t('dashboard_notifications')}
                                </h2>
                                {notificationItems.length ? notificationItems.map((item) => (
                                    <article key={item.id} style={{ padding: '10px 0', borderTop: '1px solid var(--color-green-very-light)' }}>
                                        <h3 style={{ margin: '0 0 4px', color: 'var(--color-green-deep)', fontSize: '.9rem' }}>{item.title}</h3>
                                        <p style={{ margin: 0, color: 'var(--color-green-dark)', fontSize: '.85rem', lineHeight: 1.45 }}>{formatDigits(item.message)}</p>
                                    </article>
                                )) : (
                                    <p style={{ margin: 0, color: 'var(--color-green-dark)', fontSize: '.9rem' }}>
                                        {t('no_farm_notifications')}
                                    </p>
                                )}
                            </section>
                        )}
                    </div>
                    <Link
                        to="/profile"
                        title={t('profile_nav')}
                        aria-label={t('profile_nav')}
                        style={{ backgroundColor: 'var(--color-white)', padding: '10px', borderRadius: '50%', boxShadow: '0 2px 8px rgba(0,0,0,0.03)', border: '1px solid var(--color-green-very-light)', display: 'flex' }}
                    >
                        <User color="var(--color-green-primary)" size={22} />
                    </Link>
                </div>
            </header>

            <Link to="/my-crops?action=add" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, background: 'linear-gradient(110deg, var(--color-green-deep), var(--color-green-primary))', color: '#fff', textDecoration: 'none', borderRadius: 18, padding: '18px 22px', marginBottom: 26, boxShadow: '0 8px 20px rgba(0, 90, 50, .14)' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 12, fontWeight: 850, fontSize: 'clamp(1rem, 3vw, 1.15rem)' }}><Leaf size={22} /> {t('my_crops_add')}</span>
                <span aria-hidden="true" style={{ display: 'grid', placeItems: 'center', width: 38, height: 38, borderRadius: 12, background: 'rgba(255,255,255,.16)' }}><Plus size={22} /></span>
            </Link>

            {/* 2. FARM STATUS */}
            <div className="farmer-dashboard-summary-grid" style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '24px',
                marginBottom: '32px'
            }}>
                <div style={{ backgroundColor: 'var(--color-white)', padding: '16px', borderRadius: '16px', border: '1px solid var(--color-green-very-light)', boxShadow: '0 2px 12px rgba(0,0,0,0.02)' }}>
                    <Leaf color="var(--color-green-primary)" size={20} style={{ marginBottom: '12px' }} />
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-green-medium)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>{t('primary_crop')}</div>
                    <div style={{ fontSize: '1.05rem', color: 'var(--color-green-deep)', fontWeight: 800 }}>{primaryCrop}</div>
                </div>
                <div style={{ backgroundColor: 'var(--color-white)', padding: '16px', borderRadius: '16px', border: '1px solid var(--color-green-very-light)', boxShadow: '0 2px 12px rgba(0,0,0,0.02)' }}>
                    <MapPin color="var(--color-green-primary)" size={20} style={{ marginBottom: '12px' }} />
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-green-medium)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>{t('farm_size')}</div>
                    <div style={{ fontSize: '1.05rem', color: 'var(--color-green-deep)', fontWeight: 800 }}>{farmSize}</div>
                </div>
                <div style={{ backgroundColor: 'var(--color-white)', padding: '16px', borderRadius: '16px', border: '1px solid var(--color-green-very-light)', boxShadow: '0 2px 12px rgba(0,0,0,0.02)' }}>
                    <Sun color="var(--color-green-primary)" size={20} style={{ marginBottom: '12px' }} />
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-green-medium)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>{t('cultivation_area')}</div>
                    <div style={{ fontSize: '1.05rem', color: 'var(--color-green-deep)', fontWeight: 800 }}>{activeCrop?.cultivationArea != null ? `${formatNumber(activeCrop.cultivationArea)} ${t('acres')}` : t('data_not_available')}</div>
                </div>
                <div style={{ backgroundColor: 'var(--color-white)', padding: '16px', borderRadius: '16px', border: '1px solid var(--color-green-very-light)', boxShadow: '0 2px 12px rgba(0,0,0,0.02)' }}>
                    <ShieldCheck color="var(--color-green-primary)" size={20} style={{ marginBottom: '12px' }} />
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-green-medium)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>{t('growth_stage')}</div>
                    <div style={{ fontSize: '1.05rem', color: 'var(--color-green-deep)', fontWeight: 800 }}>{stageLabel}</div>
                </div>
            </div>

            {/* DESKTOP SPLIT: Digital Twin & Insight */}
            <div className="farmer-dashboard-feature-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '32px', marginBottom: '32px' }}>

                {/* 3. DIGITAL TWIN - PREVIEW ONLY */}
                <div style={{ backgroundColor: 'var(--color-white)', borderRadius: '20px', padding: '24px', boxShadow: '0 4px 16px rgba(0, 90, 50, 0.04)', border: '1px solid var(--color-green-very-light)', display: 'flex', flexDirection: 'column' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px' }}>
                        <div>
                            <h2 style={{ fontSize: '1.2rem', color: 'var(--color-green-deep)', fontWeight: 800, marginBottom: '4px' }}>{t('my_digital_twin')}</h2>
                            <p style={{ fontSize: '0.9rem', color: 'var(--color-green-dark)', fontWeight: 500 }}>{t('digital_profile_subtitle')}</p>
                        </div>
                        <div style={{ backgroundColor: 'var(--color-green-very-light)', padding: '12px', borderRadius: '50%' }}>
                            <Activity color="var(--color-green-primary)" size={24} />
                        </div>
                    </div>

                    <div style={{ display: 'flex', gap: '20px', marginBottom: '24px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <div style={{ width: '64px', height: '64px', backgroundColor: 'var(--color-bg-lightest)', borderRadius: '16px', display: 'flex', justifyContent: 'center', alignItems: 'center', border: '2px solid var(--color-green-light)', flexShrink: 0 }}>
                            <Leaf size={32} color="var(--color-green-primary)" />
                        </div>

                        <div style={{ display: 'flex', flex: 1, justifyContent: 'space-between', gap: '8px' }}>
                            <div>
                                <div style={{ fontSize: '0.75rem', color: 'var(--color-green-medium)', fontWeight: 600 }}>{t('crop')}</div>
                                <div style={{ fontSize: '0.95rem', color: 'var(--color-green-deep)', fontWeight: 800 }}>{primaryCrop}</div>
                            </div>
                            <div>
                                <div style={{ fontSize: '0.75rem', color: 'var(--color-green-medium)', fontWeight: 600 }}>{t('soil')}</div>
                                <div style={{ fontSize: '0.95rem', color: 'var(--color-green-deep)', fontWeight: 800 }}>{activeCrop?.soilType ? t(`soil_${activeCrop.soilType}`) || activeCrop.soilType : t('data_not_available')}</div>
                            </div>
                            <div>
                                <div style={{ fontSize: '0.75rem', color: 'var(--color-green-medium)', fontWeight: 600 }}>{t('health')}</div>
                                <div style={{ fontSize: '0.95rem', color: 'var(--color-green-deep)', fontWeight: 800 }}>{stageLabel}</div>
                            </div>
                        </div>
                    </div>

                    <Link to="/digital-twin" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px', backgroundColor: 'var(--color-green-deep)', borderRadius: '12px', color: 'var(--color-white)', fontWeight: 700, fontSize: '0.95rem', textDecoration: 'none', transition: 'all 0.2s', boxShadow: '0 4px 12px rgba(0, 90, 50, 0.15)', marginTop: 'auto' }}>
                        <span>{t('view_digital_twin')}</span>
                        <ArrowRight size={20} color="var(--color-white)" />
                    </Link>
                </div>

                {/* TODAY'S FARM INSIGHT + NEW CROP INSIGHTS ACTION */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                    <div style={{ backgroundColor: 'var(--color-bg-lightest)', borderRadius: '16px', padding: '24px', borderLeft: '4px solid var(--color-green-primary)', borderTop: '1px solid var(--color-green-very-light)', borderRight: '1px solid var(--color-green-very-light)', borderBottom: '1px solid var(--color-green-very-light)', flex: 1, display: 'flex', gap: '20px', alignItems: 'center' }}>
                        <div style={{ flex: 1 }}>
                            <h2 style={{ fontSize: '1.05rem', color: 'var(--color-green-deep)', fontWeight: 800, marginBottom: '12px' }}>
                                {t('todays_insight')}
                            </h2>
                            <p style={{ color: 'var(--color-green-dark)', fontSize: '0.95rem', lineHeight: 1.6, fontWeight: 500 }}>
                                {farmerData?.insight || t('insight_fallback') || t('data_not_available')}
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {/* 5. MAIN ACTIONS */}
            <div className="farmer-dashboard-actions" style={{ display: 'grid', gap: '24px' }}>
                <Link to="/sell" style={{ backgroundColor: 'var(--color-white)', padding: '24px 20px', borderRadius: '16px', color: 'var(--color-green-deep)', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '16px', boxShadow: '0 2px 12px rgba(0,0,0,0.03)', border: '1px solid var(--color-green-very-light)', transition: 'transform 0.2s' }}>
                    <div style={{ backgroundColor: 'var(--color-green-very-light)', padding: '14px', borderRadius: '12px' }}>
                        <ShoppingBag size={26} color="var(--color-green-primary)" />
                    </div>
                    <div>
                        <div style={{ fontWeight: 800, fontSize: '1.05rem', marginBottom: '4px' }}>{t('sell_crop')}</div>
                        <div style={{ fontSize: '0.85rem', color: 'var(--color-green-dark)', fontWeight: 500 }}>{t('list_harvest')}</div>
                    </div>
                </Link>

                <Link to="/buy" style={{ backgroundColor: 'var(--color-white)', padding: '24px 20px', borderRadius: '16px', color: 'var(--color-green-deep)', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '16px', boxShadow: '0 2px 12px rgba(0,0,0,0.03)', border: '1px solid var(--color-green-very-light)', transition: 'transform 0.2s' }}>
                    <div style={{ backgroundColor: 'var(--color-green-very-light)', padding: '14px', borderRadius: '12px' }}>
                        <ShoppingCart size={26} color="var(--color-green-primary)" />
                    </div>
                    <div>
                        <div style={{ fontWeight: 800, fontSize: '1.05rem', marginBottom: '4px' }}>{t('buy_inputs')}</div>
                        <div style={{ fontSize: '0.85rem', color: 'var(--color-green-dark)', fontWeight: 500 }}>{t('find_seeds')}</div>
                    </div>
                </Link>

                <Link to="/assistant" style={{ backgroundColor: 'var(--color-white)', padding: '24px 20px', borderRadius: '16px', color: 'var(--color-green-deep)', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '16px', boxShadow: '0 2px 12px rgba(0,0,0,0.03)', border: '1px solid var(--color-green-very-light)', transition: 'transform 0.2s' }}>
                    <div style={{ backgroundColor: 'var(--color-green-very-light)', padding: '14px', borderRadius: '12px' }}>
                        <Mic size={26} color="var(--color-green-primary)" />
                    </div>
                    <div>
                        <div style={{ fontWeight: 800, fontSize: '1.05rem', marginBottom: '4px' }}>{t('ai_assistant_title')}</div>
                        <div style={{ fontSize: '0.85rem', color: 'var(--color-green-dark)', fontWeight: 500 }}>{t('ask_assistant')}</div>
                    </div>
                </Link>

                <Link to="/crop-passport" style={{ backgroundColor: 'var(--color-white)', padding: '24px 20px', borderRadius: '16px', color: 'var(--color-green-deep)', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '16px', boxShadow: '0 2px 12px rgba(0,0,0,0.03)', border: '1px solid var(--color-green-very-light)', transition: 'transform 0.2s' }}>
                    <div style={{ backgroundColor: 'var(--color-green-very-light)', padding: '14px', borderRadius: '12px' }}>
                        <ShieldCheck size={26} color="var(--color-green-primary)" />
                    </div>
                    <div>
                        <div style={{ fontWeight: 800, fontSize: '1.05rem', marginBottom: '4px' }}>{t('crop_passport_title')}</div>
                        <div style={{ fontSize: '0.85rem', color: 'var(--color-green-dark)', fontWeight: 500 }}>{t('view_crop_history')}</div>
                    </div>
                </Link>

                <Link to="/farmer-orders" style={{ backgroundColor: 'var(--color-white)', padding: '24px 20px', borderRadius: '16px', color: 'var(--color-green-deep)', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '16px', boxShadow: '0 2px 12px rgba(0,0,0,0.03)', border: '1px solid var(--color-green-very-light)', transition: 'transform 0.2s' }}>
                    <div style={{ backgroundColor: 'var(--color-green-very-light)', padding: '14px', borderRadius: '12px' }}>
                        <ShoppingBag size={26} color="var(--color-green-primary)" />
                    </div>
                    <div>
                        <div style={{ fontWeight: 800, fontSize: '1.05rem', marginBottom: '4px' }}>{t('my_orders') || 'My Orders'}</div>
                        <div style={{ fontSize: '0.85rem', color: 'var(--color-green-dark)', fontWeight: 500 }}>{t('view_sales') || 'View Sales'}</div>
                    </div>
                </Link>
            </div>
        </div>
    );
}
