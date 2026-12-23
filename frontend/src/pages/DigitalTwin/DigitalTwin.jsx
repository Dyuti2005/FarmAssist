import React, { useState, useEffect } from 'react';
import { ArrowLeft, Leaf, MapPin, Sun, ShieldCheck, Activity, Info, Droplets, FlaskConical, Bug, ChevronRight, CheckCircle2, Heart } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { API_BASE_URL } from '../../services/apiConfig.js';
import { formatFarmSize } from '../../utils/farmSize.js';
import { getDateLocale } from '../../utils/i18nHelpers';
import { translateCropName, translatePlaceName } from '../../utils/textTranslator.js';

const metricWithDemoFallback = (value, demoValue) => ({
    value: value !== null && value !== undefined && value !== '' ? value : demoValue,
    isDemo: value === null || value === undefined || value === ''
});

// Ignore the exact sensor values inserted by the former twin initializer.
const isLegacySeededTwin = (twin) => (
    twin.healthScore === 92 &&
    twin.healthStatus === 'Excellent' &&
    twin.soilPh === 6.5 &&
    twin.soilOrganicMatter === 2.1 &&
    twin.soilN === 14 &&
    twin.soilP === 32 &&
    twin.soilK === 18
);

export default function DigitalTwin() {
    const { t, lang, formatNumber, formatMetric, formatDigits } = useLanguage();
    const dateLocale = getDateLocale(lang);
    const [searchParams, setSearchParams] = useSearchParams();
    const selectedCropId = searchParams.get('cropId');

    const [dtData, setDtData] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const controller = new AbortController();
        const fetchData = async () => {
            setLoading(true);
            try {
                const token = localStorage.getItem('fc_token');
                if (!token) return;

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
                const selectedCrop = crops.find((crop) => crop.id === selectedCropId) || crops[0];
                let twin = null;
                let insights = [];
                let weather = null;

                if (selectedCrop) {
                    const twinResponse = await fetch(`${API_BASE_URL}/api/digital-twin/${selectedCrop.id}`, requestOptions);
                    if (twinResponse.ok) twin = await twinResponse.json();

                    const insightsResponse = await fetch(`${API_BASE_URL}/api/digital-twin/${selectedCrop.id}/insights`, requestOptions);
                    if (insightsResponse.ok) {
                        const insightsData = await insightsResponse.json();
                        if (insightsData.success) {
                            insights = insightsData.insights || [];
                            weather = insightsData.weather || null;
                        }
                    }
                }

                if (!controller.signal.aborted) {
                    setDtData({ profile, crops, cropId: selectedCrop?.id, twin, weather, insights });
                }
            } catch (error) {
                if (error.name !== 'AbortError') console.error('Could not load digital twin data:', error);
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        };
        fetchData();
        return () => controller.abort();
    }, [selectedCropId]);

    if (loading) return (
        <div className="farmer-loading-skeleton digital-twin-loading" role="status" aria-label={t('loading_digital_twin')}>
            <div className="skeleton-heading" />
            <div className="skeleton-summary-grid">{Array.from({ length: 6 }, (_, index) => <div className="skeleton-card" key={index} />)}</div>
            <div className="skeleton-content-grid"><div className="skeleton-panel" /><div className="skeleton-panel" /></div>
            <span className="visually-hidden">{t('loading_digital_twin')}</span>
        </div>
    );

    const activeCrop = dtData?.crops?.find((crop) => crop.id === dtData.cropId);
    const activeStageKey = activeCrop?.status ? `stage_${activeCrop.status.toLowerCase()}` : '';
    const primaryCrop = activeCrop?.cropName ? translateCropName(activeCrop.cropName, lang) : (t('data_not_available') || 'Data not available');
    const farmSize = formatFarmSize(dtData?.profile?.farmSize, t('acres') || 'acres', formatMetric);
    const location = dtData?.profile?.farmLocation ? translatePlaceName(dtData.profile.farmLocation, lang) : t('data_not_available');
    const twin = dtData?.twin || {};
    const sensorData = isLegacySeededTwin(twin) ? {} : twin;
    const weather = dtData?.weather || null;
    const insights = dtData?.insights || [];
    const soilPh = metricWithDemoFallback(sensorData.soilPh, 6.4);
    const organicMatter = metricWithDemoFallback(sensorData.soilOrganicMatter, 1.8);
    const nitrogen = metricWithDemoFallback(sensorData.soilN, 90);
    const phosphorus = metricWithDemoFallback(sensorData.soilP, 45);
    const potassium = metricWithDemoFallback(sensorData.soilK, 40);
    const moisture = metricWithDemoFallback(sensorData.soilMoisture, 28);
    const healthScore = metricWithDemoFallback(sensorData.healthScore, 78);
    const pestRisk = metricWithDemoFallback(sensorData.pestRisk, t('dt_demo_pest_risk'));
    const currentWeather = weather?.current || {};
    const temperature = metricWithDemoFallback(currentWeather.temperature, '24°C');
    const humidity = metricWithDemoFallback(currentWeather.humidity, '62%');
    const rainfall = metricWithDemoFallback(currentWeather.rainfall, '0.4 mm');
    const condition = metricWithDemoFallback(currentWeather.description, t('dt_demo_condition'));
    const soilLabel = activeCrop?.soilType ? t(`soil_${activeCrop.soilType}`) || activeCrop.soilType : t('data_not_available');
    const actionableInsights = insights.filter((insight) => insight.type !== 'info');
    const demoRecommendations = [
        t('dt_demo_rec_1').replace('{crop}', primaryCrop),
        t('dt_demo_rec_2'),
        t('dt_demo_rec_3')
    ];
    const soilMetrics = [
        { icon: FlaskConical, label: t('dt_ph'), metric: soilPh, unit: '' },
        { icon: Leaf, label: t('dt_om'), metric: organicMatter, unit: '%' },
        { label: t('dt_npk'), metrics: [['N', nitrogen], ['P', phosphorus], ['K', potassium]] },
        { icon: Droplets, label: t('dt_moisture'), metric: moisture, unit: '%' }
    ];
    const weatherMetrics = [
        [t('dt_temperature'), temperature],
        [t('dt_humidity'), humidity],
        [t('dt_rainfall'), rainfall],
        [t('dt_condition'), condition]
    ];
    const hasDemoWeather = weatherMetrics.some(([, metric]) => metric.isDemo);

    return (
        <div className="digital-twin-page" style={{ width: '100%', maxWidth: '1250px', margin: '0 auto', padding: '0 24px 100px', boxSizing: 'border-box' }}>
            {/* Header Section */}
            <div className="digital-twin-header" style={{ display: 'flex', alignItems: 'center', marginBottom: '24px', position: 'relative' }}>
                <Link to="/dashboard" style={{ display: 'flex', alignItems: 'center', gap: '16px', textDecoration: 'none', color: 'var(--color-green-deep)' }}>
                    <div style={{ padding: '8px', backgroundColor: 'var(--color-white)', borderRadius: '50%', border: '1px solid var(--color-green-very-light)', display: 'flex' }}>
                        <ArrowLeft size={20} />
                    </div>
                </Link>
                <div style={{ marginLeft: '16px' }}>
                    <h1 style={{ fontSize: '1.4rem', fontWeight: 800, margin: 0, color: 'var(--color-green-deep)' }}>{t('digital_twin_title') || 'My Digital Twin'}</h1>
                    <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--color-green-dark)', fontWeight: 500 }}>{t('dt_subtitle') || "Your farm's complete digital profile"}</p>
                </div>
            </div>

            {dtData?.crops?.length > 1 && <label style={{ display: 'block', marginBottom: 20, color: 'var(--color-green-deep)', fontWeight: 700 }}>
                {t('my_crops')}: <select value={dtData.cropId || ''} onChange={(event) => setSearchParams({ cropId: event.target.value })} style={{ marginLeft: 8, maxWidth: '100%', padding: '9px 12px', borderRadius: 10, border: '1px solid #cbd9ce', background: '#fff', color: 'var(--color-green-deep)' }}>
                    {dtData.crops.map((crop) => <option key={crop.id} value={crop.id}>{translateCropName(crop.cropName, lang)}{crop.variety ? ` — ${translateCropName(crop.variety, lang)}` : ''}</option>)}
                </select>
            </label>}
            {!dtData?.crops?.length && <div style={{ padding: 18, marginBottom: 20, borderRadius: 14, background: '#fff', border: '1px solid var(--color-green-very-light)', color: 'var(--color-green-dark)' }}>{t('crop_empty_desc')} <Link to="/my-crops?action=add" style={{ color: 'var(--color-green-deep)', fontWeight: 800 }}>{t('add_crop')}</Link></div>}

            {/* Top Stats Bar */}
            <div className="dt-summary-grid" style={{ marginBottom: '24px' }}>
                <div style={{ flex: 1, minWidth: '160px', backgroundColor: 'var(--color-white)', padding: '16px 20px', borderRadius: '16px', display: 'flex', alignItems: 'center', gap: '16px', border: '1px solid var(--color-green-very-light)', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
                    <div style={{ padding: '10px', backgroundColor: 'var(--color-bg-lightest)', borderRadius: '50%' }}>
                        <Leaf color="var(--color-green-primary)" size={20} />
                    </div>
                    <div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--color-green-medium)', fontWeight: 600 }}>{t('primary_crop') || 'Primary Crop'}</div>
                        <div style={{ fontSize: '1rem', color: 'var(--color-green-deep)', fontWeight: 800 }}>{primaryCrop}</div>
                    </div>
                </div>
                <div style={{ flex: 1, minWidth: '160px', backgroundColor: 'var(--color-white)', padding: '16px 20px', borderRadius: '16px', display: 'flex', alignItems: 'center', gap: '16px', border: '1px solid var(--color-green-very-light)', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
                    <div style={{ padding: '10px', backgroundColor: 'var(--color-bg-lightest)', borderRadius: '50%' }}>
                        <MapPin color="var(--color-green-primary)" size={20} />
                    </div>
                    <div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--color-green-medium)', fontWeight: 600 }}>{t('farm_size') || 'Farm Size'}</div>
                        <div style={{ fontSize: '1rem', color: 'var(--color-green-deep)', fontWeight: 800 }}>{farmSize}</div>
                    </div>
                </div>
                <div style={{ flex: 1, minWidth: '160px', backgroundColor: 'var(--color-white)', padding: '16px 20px', borderRadius: '16px', display: 'flex', alignItems: 'center', gap: '16px', border: '1px solid var(--color-green-very-light)', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
                    <div style={{ padding: '10px', backgroundColor: 'var(--color-bg-lightest)', borderRadius: '50%' }}><Leaf color="var(--color-green-primary)" size={20} /></div>
                    <div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--color-green-medium)', fontWeight: 600 }}>{t('cultivation_area')}</div>
                        <div style={{ fontSize: '1rem', color: 'var(--color-green-deep)', fontWeight: 800 }}>{activeCrop?.cultivationArea != null ? `${formatNumber(activeCrop.cultivationArea)} ${t('acres')}` : t('data_not_available')}</div>
                    </div>
                </div>
                <div style={{ flex: 1, minWidth: '160px', backgroundColor: 'var(--color-white)', padding: '16px 20px', borderRadius: '16px', display: 'flex', alignItems: 'center', gap: '16px', border: '1px solid var(--color-green-very-light)', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
                    <div style={{ padding: '10px', backgroundColor: 'var(--color-bg-lightest)', borderRadius: '50%' }}>
                        <Sun color="var(--color-green-primary)" size={20} />
                    </div>
                    <div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--color-green-medium)', fontWeight: 600 }}>{t('sowing_date')}</div>
                        <div style={{ fontSize: '1rem', color: 'var(--color-green-deep)', fontWeight: 800 }}>{activeCrop?.sowingDate ? new Date(activeCrop.sowingDate).toLocaleDateString(dateLocale) : t('data_not_available')}</div>
                    </div>
                </div>
                <div style={{ flex: 1, minWidth: '160px', backgroundColor: 'var(--color-white)', padding: '16px 20px', borderRadius: '16px', display: 'flex', alignItems: 'center', gap: '16px', border: '1px solid var(--color-green-very-light)', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
                    <div style={{ padding: '10px', backgroundColor: 'var(--color-bg-lightest)', borderRadius: '50%' }}>
                        <ShieldCheck color="var(--color-green-primary)" size={20} />
                    </div>
                    <div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--color-green-medium)', fontWeight: 600 }}>{t('farm_status') || 'Farm Status'}</div>
                        <div style={{ fontSize: '1rem', color: 'var(--color-green-deep)', fontWeight: 800 }}>{activeCrop ? t(activeStageKey) || activeCrop.status : t('data_not_available')}</div>
                    </div>
                </div>
                <div style={{ flex: 1, minWidth: '160px', backgroundColor: 'var(--color-white)', padding: '16px 20px', borderRadius: '16px', display: 'flex', alignItems: 'center', gap: '16px', border: '1px solid var(--color-green-very-light)', boxShadow: '0 2px 8px rgba(0,0,0,0.02)', justifyContent: 'flex-end', paddingRight: '32px' }}>
                    <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '0.75rem', color: 'var(--color-green-medium)', fontWeight: 600 }}>{t('digital_twin_status')}</div>
                            <div style={{ fontSize: '1rem', color: 'var(--color-green-primary)', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'flex-end' }}>
                            {twin.twinStatus ? (t(`status_${twin.twinStatus.toLowerCase()}`) || twin.twinStatus) : t('data_not_available')}
                        </div>
                    </div>
                </div>
            </div>

            <div className="dt-main-grid" style={{ marginBottom: '24px' }}>
                <section className="dt-glance-card">
                    <div className="dt-glance-heading">
                        <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <h2>{t('dt_glance') || 'My Farm at a Glance'}</h2>
                                <Info size={14} color="var(--color-green-medium)" />
                            </div>
                            <p className="dt-glance-profile">{primaryCrop} · {soilLabel}</p>
                        </div>
                        <span className="dt-data-origin">{t('dt_profile_basis')}</span>
                    </div>
                    <div className="dt-glance-body">
                        <div className="dt-field-image">
                            <img
                                src="/images/farm-field.webp"
                                alt={t('dt_farm_image_alt')}
                                width="1000"
                                height="800"
                                loading="lazy"
                                decoding="async"
                            />
                        </div>
                        <div className="dt-glance-details">
                            <div className="dt-glance-item">
                                <span className="dt-glance-icon"><Sun size={20} /></span>
                                <div className="dt-glance-copy">
                                    <h3>{t('dt_weather')}</h3>
                                    <strong>{formatMetric(temperature.value)} · {condition.value}</strong>
                                    <span className="dt-data-origin">{temperature.isDemo || condition.isDemo ? null : t('dt_weather_service')}</span>
                                </div>
                            </div>
                            <div className="dt-glance-item">
                                <span className="dt-glance-icon"><FlaskConical size={20} /></span>
                                <div className="dt-glance-copy">
                                    <h3>{t('dt_nutrients')}</h3>
                                    <div className="dt-nutrient-chips">
                                        {[
                                            ['N', nitrogen],
                                            ['P', phosphorus],
                                            ['K', potassium]
                                        ].map(([label, metric]) => (
                                            <span className="dt-nutrient-chip" key={label}>
                                                <strong>{label} {formatMetric(metric.value)}</strong>
                                                <small>{metric.isDemo ? null : t('dt_recorded_data')}</small>
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            </div>
                            <div className="dt-glance-item">
                                <span className="dt-glance-icon"><Bug size={20} /></span>
                                <div className="dt-glance-copy">
                                    <h3>{t('dt_pest_risk')}</h3>
                                    <strong>{formatMetric(pestRisk.value)}</strong>
                                    <span className="dt-data-origin">{pestRisk.isDemo ? null : t('dt_recorded_data')}</span>
                                </div>
                            </div>
                            <div className="dt-glance-item">
                                <span className="dt-glance-icon"><Heart size={20} /></span>
                                <div className="dt-glance-copy">
                                    <h3>{t('dt_farm_health')}</h3>
                                    <strong>{formatMetric(`${healthScore.value}/100`)}</strong>
                                    <span className="dt-data-origin">{healthScore.isDemo ? null : t('dt_recorded_data')}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Right Sidebar Stack */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                    <div style={{ backgroundColor: 'var(--color-white)', borderRadius: '24px', padding: '24px', border: '1px solid var(--color-green-very-light)', boxShadow: '0 4px 16px rgba(0,0,0,0.03)', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                        <h2 style={{ fontSize: '1.05rem', color: 'var(--color-green-deep)', margin: '0 0 24px', fontWeight: 800, alignSelf: 'flex-start' }}>{t('dt_health_score') || 'Farm Health Score'}</h2>

                        <div style={{ position: 'relative', width: '180px', height: '90px', overflow: 'hidden', marginBottom: '16px' }}>
                            <div style={{ width: '180px', height: '180px', borderRadius: '50%', border: '16px solid var(--color-bg-lightest)', borderTopColor: 'var(--color-green-primary)', borderRightColor: 'var(--color-green-primary)', transform: 'rotate(-45deg)', position: 'absolute', top: 0, left: 0 }}></div>
                            <div style={{ position: 'absolute', bottom: '0', left: '50%', transform: 'translate(-50%, 0)', textAlign: 'center' }}>
                                <div style={{ fontSize: '1rem', fontWeight: 900, color: 'var(--color-green-deep)', lineHeight: 1 }}>{formatMetric(`${healthScore.value}/100`)}</div>
                                <div style={{ fontSize: '0.85rem', color: 'var(--color-green-primary)', fontWeight: 700, marginTop: '2px' }}>{healthScore.isDemo ? t('dt_demo_score') : twin.healthStatus || t('dt_recorded_data')}</div>
                            </div>
                        </div>

                        <div style={{ width: '100%', backgroundColor: 'var(--color-bg-lightest)', padding: '16px', borderRadius: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid var(--color-green-very-light)' }}>
                            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-green-deep)' }}>
                                {healthScore.isDemo ? t('dt_demo_health_note') : t('dt_recorded_health_note')}
                                <div className="dt-data-origin">{healthScore.isDemo ? null : t('dt_recorded_data')}</div>
                            </div>
                            <Leaf size={28} color="var(--color-green-primary)" />
                        </div>
                    </div>

                    <div style={{ backgroundColor: 'var(--color-white)', borderRadius: '24px', padding: '24px', border: '1px solid var(--color-green-very-light)', boxShadow: '0 4px 16px rgba(0,0,0,0.03)', flex: 1 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
                            <h2 style={{ fontSize: '1.05rem', color: 'var(--color-green-deep)', margin: 0, fontWeight: 800 }}>{t('dt_recent_activity') || 'Recent Farm Activity'}</h2>
                            <div style={{ fontSize: '0.8rem', color: 'var(--color-green-primary)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>{t('view_all') || 'View All'} <ChevronRight size={14} /></div>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                            <div style={{ fontSize: '0.85rem', color: 'var(--color-green-medium)', textAlign: 'center' }}>{t('crop_no_activity')}</div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Crop Timeline: dates and stage are read from this farmer's crop record. */}
            <div style={{ backgroundColor: 'var(--color-white)', borderRadius: '24px', padding: '24px 32px', border: '1px solid var(--color-green-very-light)', boxShadow: '0 4px 16px rgba(0,0,0,0.03)', marginBottom: '24px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '24px' }}>
                    <h2 style={{ fontSize: '1.05rem', color: 'var(--color-green-deep)', margin: 0, fontWeight: 800 }}>{t('dt_timeline') || 'Crop Details'}</h2>
                    <Info size={14} color="var(--color-green-medium)" />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 18 }}>
                    {[
                        [t('sowing_date'), activeCrop?.sowingDate ? new Date(activeCrop.sowingDate).toLocaleDateString(dateLocale) : t('data_not_available')],
                        [t('growth_stage'), activeCrop ? t(`stage_${activeCrop.status.toLowerCase()}`) || activeCrop.status : t('data_not_available')],
                        [t('expected_harvest_date'), activeCrop?.expectedHarvestDate ? new Date(activeCrop.expectedHarvestDate).toLocaleDateString(dateLocale) : t('data_not_available')]
                    ].map(([label, value]) => <div key={label} style={{ background: 'var(--color-bg-lightest)', borderRadius: 14, padding: 16 }}><div style={{ color: 'var(--color-green-medium)', fontSize: '.8rem', fontWeight: 700, marginBottom: 6 }}>{label}</div><div style={{ color: 'var(--color-green-deep)', fontWeight: 800 }}>{value}</div></div>)}
                </div>
            </div>

            {/* Bottom Insight Rows */}
            <div className="dt-lower-grid">
                <section className="dt-detail-card">
                    <div className="dt-detail-heading">
                        <div>
                            <h2>{t('dt_soil_health')}</h2>
                            <p>{t('soil_type')}: {soilLabel} <span className="dt-data-origin">{t('dt_recorded_data')}</span></p>
                        </div>
                        <Info size={14} color="var(--color-green-medium)" />
                    </div>
                    <div className="dt-metric-list">
                        {soilMetrics.map(({ icon: Icon, label, metric, unit, metrics }) => (
                            <div className="dt-metric-row" key={label}>
                                <div className="dt-metric-label">
                                    {Icon ? <Icon size={16} color="var(--color-green-primary)" /> : <Activity size={16} color="var(--color-green-primary)" />}
                                    <span>{label}</span>
                                </div>
                                {metrics ? (
                                    <div className="dt-nutrient-chips">
                                        {metrics.map(([nutrient, value]) => (
                                            <span className="dt-nutrient-chip" key={nutrient}>
                                                <strong>{nutrient} {formatMetric(value.value)}</strong>
                                                <small>{value.isDemo ? null : t('dt_recorded_data')}</small>
                                            </span>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="dt-metric-value">
                                        <strong>{formatMetric(metric.value)}{unit}</strong>
                                        <small>{metric.isDemo ? null : t('dt_recorded_data')}</small>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                    <p className="dt-demo-note">{t('dt_demo_disclaimer')}</p>
                </section>

                <section className="dt-detail-card">
                    <div className="dt-detail-heading">
                        <div>
                            <h2>{t('dt_weather_fc')}</h2>
                            <p>{location}</p>
                        </div>
                        <span className="dt-data-origin">{hasDemoWeather ? null : t('dt_weather_service')}</span>
                    </div>
                    <div className="dt-weather-metrics">
                        {weatherMetrics.map(([label, metric]) => (
                            <div className="dt-weather-metric" key={label}>
                                <span>{label}</span>
                                <strong>{formatMetric(metric.value)}</strong>
                                <small>{metric.isDemo ? null : t('dt_weather_service')}</small>
                            </div>
                        ))}
                    </div>
                    <div className="dt-forecast">
                        {weather?.forecast?.length ? (
                            <div className="dt-forecast-list">
                                {weather.forecast.map((day, index) => (
                                    <div className="dt-forecast-day" key={`${day.day}-${index}`}>
                                        {day.description?.toLowerCase().includes('rain') ? <Droplets size={20} color="var(--color-green-primary)" /> : <Sun size={20} color="var(--color-green-primary)" />}
                                        <strong>{day.day}</strong>
                                        <span>{formatMetric(day.temperature)}</span>
                                        <small>{day.description}</small>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="dt-demo-note">{t('dt_no_forecast')}</p>
                        )}
                    </div>
                </section>

                <div style={{ backgroundColor: 'var(--color-bg-lightest)', borderRadius: '24px', padding: '24px', border: '1px solid var(--color-green-very-light)', boxShadow: '0 4px 16px rgba(0,0,0,0.03)', display: 'flex', flexDirection: 'column' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                        <div style={{ width: '8px', height: '8px', backgroundColor: 'var(--color-green-primary)', borderRadius: '50%' }}></div>
                        <h2 style={{ fontSize: '1.05rem', color: 'var(--color-green-deep)', margin: 0, fontWeight: 800 }}>{t('dt_smart_rec') || 'Smart Recommendations'}</h2>
                        <Info size={14} color="var(--color-green-medium)" />
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-green-medium)', marginBottom: '20px' }}>
                        {actionableInsights.length > 0 ? t('dt_data_fusion_note') : t('dt_demo_recommendation_note')}
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', flex: 1 }}>
                        {actionableInsights.length > 0 ? (
                            actionableInsights.map((insight, idx) => (
                                <div key={idx} style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                                    <CheckCircle2 color="var(--color-green-primary)" size={16} style={{ marginTop: '2px', flexShrink: 0 }} />
                                    <div style={{ fontSize: '0.85rem', color: 'var(--color-green-deep)', fontWeight: 600, lineHeight: 1.5 }}>
                                        <span style={{ textTransform: 'capitalize', fontWeight: 800 }}>{t('dt_data_based')}:</span> {formatDigits(insight.message)}
                                    </div>
                                </div>
                            ))
                        ) : (
                            demoRecommendations.map((recommendation, idx) => (
                                <div key={idx} style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                                    <CheckCircle2 color="var(--color-green-primary)" size={16} style={{ marginTop: '2px', flexShrink: 0 }} />
                                    <div style={{ fontSize: '0.85rem', color: 'var(--color-green-deep)', fontWeight: 600, lineHeight: 1.5 }}>
                                        {recommendation}
                                    </div>
                                </div>
                            ))
                        )}
                    </div>

                    <button style={{ width: '100%', padding: '12px', backgroundColor: 'var(--color-white)', border: '1px solid var(--color-green-very-light)', borderRadius: '12px', color: 'var(--color-green-deep)', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer', marginTop: '16px', boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}>
                        {t('dt_view_all_rec') || 'View All Recommendations'}
                    </button>
                </div>
            </div>
        </div>
    );
}
