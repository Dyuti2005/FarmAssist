import React, { useEffect, useMemo, useState } from 'react';
import {
    Activity,
    ArrowLeft,
    CalendarDays,
    CheckCircle2,
    Copy,
    Droplets,
    ExternalLink,
    Leaf,
    MapPin,
    QrCode,
    ShieldCheck,
    Sprout,
    Tractor
} from 'lucide-react';
import QRCode from 'qrcode';
import { Link, useSearchParams } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { API_BASE_URL } from '../../services/apiConfig.js';
import { formatFarmSize } from '../../utils/farmSize.js';
import { getProductImage } from '../../utils/imageMapper.js';
import { getDateLocale } from '../../utils/i18nHelpers';
import { cropProfileDefaults, farmerProfileDefaults } from '../../constants/farmerProfileDefaults.js';
import { translateCropName, translatePlaceName } from '../../utils/textTranslator.js';

const localizedCropImageMap = [
    ['ಗೋಧಿ', '/images/wheat.png'],
    ['गेहूँ', '/images/wheat.png'],
    ['ಅಕ್ಕಿ', '/images/rice.png'],
    ['ಭತ್ತ', '/images/rice.png'],
    ['चावल', '/images/rice.png'],
    ['धान', '/images/rice.png'],
    ['ಮೆಕ್ಕೆಜೋಳ', '/images/maize.jpg'],
    ['मक्का', '/images/maize.jpg'],
    ['ಟೊಮೆಟೊ', '/images/tomato.png'],
    ['टमाटर', '/images/tomato.png'],
    ['ಕಡಲೆಕಾಯಿ', '/images/groundnut.jpg'],
    ['मूँगफली', '/images/groundnut.jpg'],
    ['ಈರುಳ್ಳಿ', '/images/onions.jpg'],
    ['प्याज़', '/images/onions.jpg'],
    ['ಆಲೂಗಡ್ಡೆ', '/images/potatoes.jpg'],
    ['आलू', '/images/potatoes.jpg']
];

const formatDate = (value, lang) => {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    return date.toLocaleDateString(
        getDateLocale(lang),
        { day: '2-digit', month: 'short', year: 'numeric' }
    );
};

const stageLabel = (status, t) => {
    if (!status) return t('data_not_available');
    return t(`stage_${status.toLowerCase().replaceAll(' ', '_')}`) || status;
};

export default function CropPassport() {
    const { t, lang, formatMetric } = useLanguage();
    const [searchParams] = useSearchParams();
    const requestedPassportNumber = searchParams.get('passport')?.trim() || '';
    const requestedCropId = searchParams.get('crop')?.trim() || '';
    const [passportData, setPassportData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [verifying, setVerifying] = useState(false);
    const [qrDataUrl, setQrDataUrl] = useState('');
    const [copied, setCopied] = useState('');

    useEffect(() => {
        let isCurrentRequest = true;
        const fetchData = async () => {
            setLoading(true);
            try {
                const token = localStorage.getItem('fc_token');
                if (!token) {
                    setPassportData(null);
                    setLoading(false);
                    return;
                }

                const headers = { Authorization: `Bearer ${token}` };
                const [profileResponse, cropsResponse] = await Promise.all([
                    fetch(`${API_BASE_URL}/api/farmers/me`, { headers }),
                    fetch(`${API_BASE_URL}/api/crops`, { headers })
                ]);

                if (!profileResponse.ok || !cropsResponse.ok) {
                    if (isCurrentRequest) setPassportData(null);
                    return;
                }

                const profile = await profileResponse.json();
                const crops = await cropsResponse.json();
                const requestedPassportCrop = requestedPassportNumber
                    ? crops.find((item) => item.passports?.some(
                        (itemPassport) => String(itemPassport.passportNumber) === requestedPassportNumber
                    ))
                    : null;
                const requestedCrop = requestedCropId
                    ? crops.find((item) => String(item.id) === requestedCropId)
                    : null;
                const crop = requestedPassportCrop
                    || requestedCrop
                    || (requestedPassportNumber || requestedCropId
                        ? null
                        : crops.find((item) => item.passports?.length > 0) || crops[0] || null);

                if (!crop) {
                    if (isCurrentRequest) setPassportData(null);
                    return;
                }

                let rawPassport = requestedPassportNumber
                    ? crop.passports?.find((itemPassport) => String(itemPassport.passportNumber) === requestedPassportNumber) || null
                    : crop.passports?.[0] || null;
                if (rawPassport?.id) {
                    const passportResponse = await fetch(`${API_BASE_URL}/api/crop-passports/${rawPassport.id}`, { headers });
                    if (passportResponse.ok) rawPassport = await passportResponse.json();
                }

                let twin = null;
                const twinResponse = await fetch(`${API_BASE_URL}/api/digital-twin/${crop.id}`, { headers });
                if (twinResponse.ok) twin = await twinResponse.json();

                if (isCurrentRequest) setPassportData({ crop, profile, rawPassport, twin });
            } catch (error) {
                console.error(error);
                if (isCurrentRequest) setPassportData(null);
            } finally {
                if (isCurrentRequest) setLoading(false);
            }
        };

        fetchData();
        return () => {
            isCurrentRequest = false;
        };
    }, [requestedPassportNumber, requestedCropId]);

    const sourceCrop = passportData?.crop;
    const crop = sourceCrop ? {
        ...cropProfileDefaults,
        ...sourceCrop,
        id: sourceCrop.id || cropProfileDefaults.id,
        cropName: sourceCrop.cropName || cropProfileDefaults.cropName,
        variety: sourceCrop.variety || cropProfileDefaults.variety,
        cultivationArea: sourceCrop.cultivationArea ?? cropProfileDefaults.cultivationArea,
        soilType: sourceCrop.soilType || cropProfileDefaults.soilType,
        irrigationMethod: sourceCrop.irrigationMethod || cropProfileDefaults.irrigationMethod,
        status: sourceCrop.status || cropProfileDefaults.status,
        sowingDate: sourceCrop.sowingDate || cropProfileDefaults.sowingDate,
        expectedHarvestDate: sourceCrop.actualHarvestDate || sourceCrop.expectedHarvestDate || cropProfileDefaults.expectedHarvestDate
    } : null;
    const passport = passportData?.rawPassport;
    const profileData = passportData?.profile || {};
    const profile = {
        ...profileData,
        farmLocation: profileData.farmLocation || farmerProfileDefaults.location,
        farmSize: formatFarmSize(profileData.farmSize || farmerProfileDefaults.farmSize, t('acres') || 'acres', formatMetric)
    };

    useEffect(() => {
        if (!crop) return;
        const traceUrl = passport?.blockchainTransactionHash
            ? `https://amoy.polygonscan.com/tx/${passport.blockchainTransactionHash}`
            : passport?.passportNumber
                ? `${window.location.origin}/crop-passport?passport=${encodeURIComponent(passport.passportNumber)}`
                : `${window.location.origin}/crop-passport?crop=${encodeURIComponent(crop.id)}`;

        QRCode.toDataURL(traceUrl, {
            width: 240,
            margin: 1,
            color: { dark: '#005A32', light: '#FFFFFF' }
        }).then(setQrDataUrl).catch(() => setQrDataUrl(''));
    }, [crop, passport]);

    const cropImage = useMemo(() => {
        const name = (crop?.cropName || '').trim().toLowerCase();
        return localizedCropImageMap.find(([key]) => name.includes(key))?.[1]
            || getProductImage(crop?.cropName);
    }, [crop?.cropName]);

    const handleVerify = async () => {
        if (!passport?.id) return alert(t('no_passport_record'));
        setVerifying(true);
        try {
            const token = localStorage.getItem('fc_token');
            const response = await fetch(`${API_BASE_URL}/api/crop-passports/${passport.id}/register`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`
                }
            });
            const result = await response.json();
            if (response.ok) {
                setPassportData((current) => ({
                    ...current,
                    rawPassport: result.data
                }));
            } else {
                alert(t('verification_failed'));
            }
        } catch (error) {
            console.error(error);
            alert(t('verification_failed'));
        } finally {
            setVerifying(false);
        }
    };

    const copyValue = async (value, key) => {
        if (!value) return;
        try {
            await navigator.clipboard.writeText(value);
            setCopied(key);
            window.setTimeout(() => setCopied(''), 1600);
        } catch (error) {
            console.error(error);
        }
    };

    if (loading) {
        return (
            <div className="passport-loading" role="status">
                <div className="passport-loading-mark"><Sprout size={28} /></div>
                {t('loading_passport_data')}
            </div>
        );
    }

    if (!crop) {
        return (
            <main className="passport-empty">
                <div className="passport-empty-icon"><Sprout size={34} /></div>
                <h1>{t('crop_empty_title')}</h1>
                <p>{t('crop_empty_desc')}</p>
                <Link to="/my-crops?action=add" className="passport-primary-button">
                    {t('add_crop')}
                </Link>
            </main>
        );
    }

    const sowingDate = formatDate(crop.sowingDate, lang);
    const actualHarvestDate = formatDate(crop.actualHarvestDate, lang);
    const expectedHarvestDate = formatDate(crop.expectedHarvestDate, lang);
    const batchId = crop.id.length > 18
        ? `${crop.id.slice(0, 8)}...${crop.id.slice(-7)}`
        : crop.id;
    const cropCreatedDate = formatDate(crop.createdAt, lang);
    const twinUpdatedDate = formatDate(passportData.twin?.updatedAt, lang);
    const verified = passport?.blockchainStatus === 'VERIFIED';

    const lifecycle = [
        cropCreatedDate && { label: t('cp_batch') || 'Passport record', date: cropCreatedDate, icon: Leaf },
        sowingDate && { label: t('cp_planted') || 'Sowing', date: sowingDate, icon: Sprout },
        twinUpdatedDate && crop.status && { label: stageLabel(crop.status, t), date: twinUpdatedDate, icon: Activity },
        (actualHarvestDate || expectedHarvestDate) && {
            label: actualHarvestDate ? (t('cp_harvested') || 'Harvest completed') : (t('expected_harvest_date') || 'Expected harvest'),
            date: actualHarvestDate || expectedHarvestDate,
            icon: CalendarDays
        }
    ].filter(Boolean);

    const practices = [
        {
            icon: MapPin,
            label: t('location') || 'Location',
            value: profile?.farmLocation ? translatePlaceName(profile.farmLocation, lang) : t('data_not_available')
        },
        {
            icon: Tractor,
            label: t('cultivation_area') || 'Cultivation area',
            value: formatFarmSize(crop.cultivationArea, t('acres') || 'acres', formatMetric)
        },
        {
            icon: Tractor,
            label: t('farm_size') || 'Farm size',
            value: profile.farmSize
        },
        {
            icon: Leaf,
            label: t('soil_type') || 'Soil type',
            value: crop.soilType ? (t(`soil_${crop.soilType}`) || crop.soilType) : t('data_not_available')
        },
        {
            icon: Droplets,
            label: t('irrigation_method') || 'Irrigation',
            value: crop.irrigationMethod
                ? (t(`irrigation_${crop.irrigationMethod}`) || crop.irrigationMethod)
                : t('data_not_available')
        }
    ];

    const verificationUrl = passport?.blockchainTransactionHash
        ? `https://amoy.polygonscan.com/tx/${passport.blockchainTransactionHash}`
        : null;

    return (
        <main className="crop-passport-page">
            <style>{`
                .crop-passport-page {
                    width: 100%;
                    max-width: 1280px;
                    margin: 0 auto;
                    align-self: center;
                    padding: 0 clamp(16px, 3vw, 32px) 100px;
                    background: var(--color-bg-lightest);
                    box-sizing: border-box;
                }
                .passport-loading, .passport-empty {
                    max-width: 760px;
                    margin: 40px auto;
                    padding: 32px 24px;
                    text-align: center;
                    color: var(--color-green-deep);
                    background: var(--color-white);
                    border: 1px solid var(--color-green-very-light);
                    border-radius: 18px;
                }
                .passport-loading {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 12px;
                    font-weight: 750;
                }
                .passport-loading-mark, .passport-empty-icon {
                    display: grid;
                    place-items: center;
                    width: 52px;
                    height: 52px;
                    border-radius: 16px;
                    background: var(--color-green-very-light);
                    color: var(--color-green-primary);
                }
                .passport-empty-icon { margin: 0 auto 14px; }
                .passport-empty h1 { margin: 0 0 8px; }
                .passport-empty p { color: var(--color-green-dark); line-height: 1.6; margin-bottom: 20px; }
                .passport-back {
                    display: inline-flex;
                    align-items: center;
                    gap: 8px;
                    color: var(--color-green-dark);
                    font-weight: 750;
                    margin-bottom: 18px;
                }
                .passport-page-heading {
                    display: flex;
                    justify-content: space-between;
                    align-items: end;
                    gap: 18px;
                    margin-bottom: 14px;
                }
                .passport-page-heading h1 {
                    margin: 0;
                    color: var(--color-green-deep);
                    font-size: clamp(1.75rem, 4vw, 2.25rem);
                    letter-spacing: -0.035em;
                    line-height: 1.05;
                }
                .passport-page-heading p {
                    margin: 4px 0 0;
                    color: var(--color-green-dark);
                    line-height: 1.5;
                }
                .passport-status {
                    display: inline-flex;
                    align-items: center;
                    gap: 7px;
                    flex-shrink: 0;
                    padding: 9px 12px;
                    border-radius: 999px;
                    border: 1px solid var(--color-green-light);
                    background: var(--color-green-very-light);
                    color: var(--color-green-deep);
                    font-size: .82rem;
                    font-weight: 800;
                }
                .passport-hero {
                    min-height: 300px;
                    display: grid;
                    grid-template-columns: minmax(280px, 1fr) minmax(0, 1.62fr);
                    align-items: center;
                    overflow: hidden;
                    border: 1px solid var(--color-green-very-light);
                    border-radius: 22px;
                    background: var(--color-white);
                    box-shadow: 0 10px 30px rgba(0, 90, 50, .07);
                    margin-bottom: 22px;
                }
                .passport-hero-copy {
                    display: flex;
                    flex-direction: column;
                    justify-content: center;
                    padding: clamp(22px, 3vw, 34px);
                    min-width: 0;
                    grid-column: 2;
                    grid-row: 1;
                }
                .passport-hero-kicker {
                    display: inline-flex;
                    align-items: center;
                    gap: 7px;
                    color: var(--color-green-dark);
                    font-size: .82rem;
                    font-weight: 850;
                    letter-spacing: .08em;
                    text-transform: uppercase;
                    margin-bottom: 12px;
                }
                .passport-hero h2 {
                    margin: 0;
                    color: var(--color-green-deep);
                    font-size: clamp(2.4rem, 4.6vw, 3.5rem);
                    line-height: 1.05;
                    letter-spacing: -.04em;
                }
                .passport-hero-variety {
                    margin: 9px 0 20px;
                    color: var(--color-green-dark);
                    font-size: 1.25rem;
                    font-weight: 650;
                }
                .passport-detail-grid {
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 14px 20px;
                }
                .passport-detail {
                    display: grid;
                    grid-template-columns: 38px minmax(0, 1fr);
                    align-items: center;
                    gap: 11px;
                    min-width: 0;
                }
                .passport-detail-icon {
                    width: 38px;
                    height: 38px;
                    display: grid;
                    place-items: center;
                    border-radius: 10px;
                    background: var(--color-bg-lightest);
                    color: var(--color-green-primary);
                }
                .passport-detail-label {
                    color: var(--color-green-medium);
                    font-size: .85rem;
                    font-weight: 800;
                    margin-bottom: 3px;
                }
                .passport-detail-value {
                    color: var(--color-green-deep);
                    font-size: 1.05rem;
                    font-weight: 800;
                    line-height: 1.35;
                    overflow-wrap: anywhere;
                }
                .passport-hero-image {
                    height: 280px;
                    min-height: 0;
                    align-self: center;
                    background: var(--color-green-very-light);
                    overflow: hidden;
                    grid-column: 1;
                    grid-row: 1;
                }
                .passport-hero-image img {
                    width: 100%;
                    height: 100%;
                    object-fit: cover;
                    display: block;
                    transition: transform .55s ease;
                }
                .passport-hero:hover .passport-hero-image img { transform: scale(1.025); }
                .passport-content-grid {
                    display: grid;
                    grid-template-columns: minmax(0, 1.18fr) minmax(300px, .82fr);
                    gap: 22px;
                    align-items: start;
                }
                .passport-card {
                    background: var(--color-white);
                    border: 1px solid var(--color-green-very-light);
                    border-radius: 18px;
                    padding: 22px;
                    box-shadow: 0 4px 16px rgba(0, 90, 50, .04);
                }
                .passport-card + .passport-card { margin-top: 22px; }
                .passport-card-heading {
                    display: flex;
                    align-items: center;
                    gap: 10px;
                    margin-bottom: 18px;
                    color: var(--color-green-deep);
                }
                .passport-card-heading-icon {
                    width: 38px;
                    height: 38px;
                    display: grid;
                    place-items: center;
                    flex-shrink: 0;
                    border-radius: 11px;
                    background: var(--color-green-very-light);
                    color: var(--color-green-primary);
                }
                .passport-card-heading h2 {
                    margin: 0;
                    font-size: 1.08rem;
                    letter-spacing: -.01em;
                }
                .passport-timeline {
                    position: relative;
                    display: grid;
                    gap: 0;
                }
                .passport-timeline-item {
                    position: relative;
                    display: grid;
                    grid-template-columns: 42px minmax(0, 1fr);
                    gap: 12px;
                    min-height: 74px;
                }
                .passport-timeline-item:not(:last-child)::after {
                    content: '';
                    position: absolute;
                    left: 20px;
                    top: 38px;
                    bottom: -2px;
                    width: 2px;
                    background: var(--color-green-light);
                }
                .passport-timeline-icon {
                    position: relative;
                    z-index: 1;
                    width: 42px;
                    height: 42px;
                    display: grid;
                    place-items: center;
                    border-radius: 50%;
                    border: 5px solid var(--color-white);
                    background: var(--color-green-primary);
                    color: var(--color-white);
                    box-shadow: 0 0 0 1px var(--color-green-light);
                }
                .passport-timeline-copy {
                    padding: 3px 0 18px;
                }
                .passport-timeline-copy strong {
                    display: block;
                    color: var(--color-green-deep);
                    font-size: .95rem;
                    margin-bottom: 4px;
                }
                .passport-timeline-copy span {
                    color: var(--color-green-dark);
                    font-size: .82rem;
                    font-weight: 650;
                }
                .passport-practice-grid {
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 12px;
                }
                .passport-practice {
                    min-width: 0;
                    display: flex;
                    align-items: center;
                    gap: 11px;
                    min-height: 82px;
                    padding: 13px;
                    border: 1px solid var(--color-green-very-light);
                    border-radius: 14px;
                    background: var(--color-bg-lightest);
                    transition: transform .2s ease, border-color .2s ease, box-shadow .2s ease;
                }
                .passport-practice:hover {
                    transform: translateY(-2px);
                    border-color: var(--color-green-light);
                    box-shadow: 0 7px 18px rgba(0, 90, 50, .06);
                }
                .passport-practice-icon {
                    width: 40px;
                    height: 40px;
                    display: grid;
                    place-items: center;
                    flex-shrink: 0;
                    border-radius: 12px;
                    background: var(--color-white);
                    color: var(--color-green-primary);
                    border: 1px solid var(--color-green-very-light);
                }
                .passport-practice-label {
                    color: var(--color-green-medium);
                    font-size: .72rem;
                    font-weight: 800;
                    margin-bottom: 4px;
                }
                .passport-practice-value {
                    color: var(--color-green-deep);
                    font-size: .88rem;
                    font-weight: 800;
                    overflow-wrap: anywhere;
                }
                .passport-blockchain {
                    position: sticky;
                    top: 18px;
                }
                .passport-qr-wrap {
                    display: grid;
                    grid-template-columns: 126px minmax(0, 1fr);
                    align-items: center;
                    gap: 16px;
                    margin-bottom: 18px;
                }
                .passport-qr {
                    width: 126px;
                    height: 126px;
                    padding: 7px;
                    border: 1px solid var(--color-green-light);
                    border-radius: 14px;
                    background: var(--color-white);
                }
                .passport-qr img { width: 100%; height: 100%; display: block; }
                .passport-qr-placeholder {
                    width: 126px;
                    height: 126px;
                    display: grid;
                    place-items: center;
                    border-radius: 14px;
                    background: var(--color-bg-lightest);
                    color: var(--color-green-primary);
                }
                .passport-verification-copy strong {
                    display: block;
                    color: var(--color-green-deep);
                    margin-bottom: 5px;
                }
                .passport-verification-copy span {
                    color: var(--color-green-dark);
                    font-size: .82rem;
                    line-height: 1.45;
                }
                .passport-evidence {
                    display: grid;
                    gap: 10px;
                }
                .passport-evidence-row {
                    display: grid;
                    grid-template-columns: 104px minmax(0, 1fr) 30px;
                    align-items: center;
                    gap: 8px;
                    padding: 10px;
                    border-radius: 11px;
                    background: var(--color-bg-lightest);
                }
                .passport-evidence-label {
                    color: var(--color-green-medium);
                    font-size: .72rem;
                    font-weight: 800;
                }
                .passport-evidence-value {
                    min-width: 0;
                    color: var(--color-green-deep);
                    font-size: .78rem;
                    font-weight: 750;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                }
                .passport-copy-button, .passport-external-button {
                    width: 30px;
                    height: 30px;
                    display: grid;
                    place-items: center;
                    border-radius: 8px;
                    color: var(--color-green-primary);
                    background: var(--color-white);
                    border: 1px solid var(--color-green-very-light);
                }
                .passport-primary-button, .passport-verify-button {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 8px;
                    min-height: 42px;
                    border-radius: 11px;
                    padding: 10px 14px;
                    background: var(--color-green-deep);
                    color: var(--color-white);
                    border: 0;
                    font-weight: 800;
                    text-decoration: none;
                }
                .passport-verify-button { width: 100%; margin-top: 14px; }
                .passport-verify-button:disabled { opacity: .65; cursor: wait; }
                @keyframes passportFadeUp {
                    from { opacity: 0; transform: translateY(8px); }
                    to { opacity: 1; transform: translateY(0); }
                }
                .passport-hero, .passport-card { animation: passportFadeUp .38s ease-out both; }
                .passport-card:nth-of-type(2) { animation-delay: .06s; }
                @media (max-width: 860px) {
                    .passport-content-grid { grid-template-columns: 1fr; }
                    .passport-blockchain { position: static; }
                }
                @media (max-width: 760px) {
                    .passport-hero { grid-template-columns: 1fr; }
                    .passport-hero-copy { grid-column: 1; grid-row: 2; }
                    .passport-hero-image { height: 220px; grid-column: 1; grid-row: 1; }
                }
                @media (max-width: 600px) {
                    .crop-passport-page { padding: 0 14px 92px; }
                    .passport-page-heading { align-items: flex-start; flex-direction: column; }
                    .passport-hero-copy { padding: 22px 18px; }
                    .passport-hero-image { height: 200px; }
                    .passport-detail-grid { grid-template-columns: 1fr; }
                    .passport-practice-grid { grid-template-columns: 1fr; }
                    .passport-card { padding: 17px; }
                    .passport-qr-wrap { grid-template-columns: 112px minmax(0, 1fr); gap: 12px; }
                    .passport-qr, .passport-qr-placeholder { width: 112px; height: 112px; }
                    .passport-evidence-row { grid-template-columns: 82px minmax(0, 1fr) 30px; }
                }
                @media (prefers-reduced-motion: reduce) {
                    .passport-hero, .passport-card { animation: none; }
                    .passport-hero-image img, .passport-practice { transition: none; }
                }
            `}</style>

            <Link to="/dashboard" className="passport-back">
                <ArrowLeft size={18} />
                {t('back_to_dashboard') || 'Back to Dashboard'}
            </Link>

            <header className="passport-page-heading">
                <div>
                    <h1>{t('cp_title') || 'My Crop Passport'}</h1>
                    <p>{t('cp_subtitle') || 'Complete traceability and history of your crop.'}</p>
                </div>
                <div className="passport-status">
                    {verified ? <CheckCircle2 size={16} /> : <ShieldCheck size={16} />}
                    {verified
                        ? (t('passport_verified') || 'Passport verified on-chain')
                        : (t('status_pending') || 'Pending verification')}
                </div>
            </header>

            <section className="passport-hero" aria-label={t('cp_overview') || 'Crop Overview'}>
                <div className="passport-hero-copy">
                    <div className="passport-hero-kicker">
                        <Sprout size={15} />
                        {t('cp_overview') || 'Crop Overview'}
                    </div>
                    <h2>{translateCropName(crop.cropName, lang)}</h2>
                    <p className="passport-hero-variety">
                        {crop.variety ? translateCropName(crop.variety, lang) : t('data_not_available')}
                    </p>

                    <div className="passport-detail-grid">
                        <div className="passport-detail">
                            <div className="passport-detail-icon"><Leaf size={17} /></div>
                            <div>
                                <div className="passport-detail-label">{t('cp_batch') || 'Crop ID'}</div>
                                <div className="passport-detail-value" title={crop.id} aria-label={`${t('cp_batch') || 'Batch ID'} ${crop.id}`}>{batchId}</div>
                            </div>
                        </div>
                        <div className="passport-detail">
                            <div className="passport-detail-icon"><Activity size={17} /></div>
                            <div>
                                <div className="passport-detail-label">{t('growth_stage') || 'Growth stage'}</div>
                                <div className="passport-detail-value">{stageLabel(crop.status, t)}</div>
                            </div>
                        </div>
                        <div className="passport-detail">
                            <div className="passport-detail-icon"><Sprout size={17} /></div>
                            <div>
                                <div className="passport-detail-label">{t('cp_planted') || 'Sowing date'}</div>
                                <div className="passport-detail-value">{sowingDate || t('data_not_available')}</div>
                            </div>
                        </div>
                        <div className="passport-detail">
                            <div className="passport-detail-icon"><CalendarDays size={17} /></div>
                            <div>
                                <div className="passport-detail-label">{actualHarvestDate ? (t('cp_harvested') || 'Harvest date') : (t('expected_harvest_date') || 'Expected harvest')}</div>
                                <div className="passport-detail-value">{actualHarvestDate || expectedHarvestDate || t('data_not_available')}</div>
                            </div>
                        </div>
                    </div>
                </div>
                <div className="passport-hero-image">
                    <img
                        src={cropImage}
                        alt={translateCropName(crop.cropName, lang)}
                        onError={(event) => {
                            event.currentTarget.onerror = null;
                            event.currentTarget.src = '/images/farm-field.webp';
                        }}
                    />
                </div>
            </section>

            <div className="passport-content-grid">
                <div>
                    <section className="passport-card">
                        <div className="passport-card-heading">
                            <div className="passport-card-heading-icon"><Activity size={20} /></div>
                            <h2>{t('cp_lifecycle') || 'Crop Lifecycle'}</h2>
                        </div>
                        {lifecycle.length ? (
                            <div className="passport-timeline">
                                {lifecycle.map((stage, index) => {
                                    const Icon = stage.icon;
                                    return (
                                        <div className="passport-timeline-item" key={`${stage.label}-${index}`}>
                                            <div className="passport-timeline-icon"><Icon size={16} /></div>
                                            <div className="passport-timeline-copy">
                                                <strong>{stage.label}</strong>
                                                <span>{stage.date}</span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <p style={{ color: 'var(--color-green-dark)' }}>{t('crop_no_activity')}</p>
                        )}
                    </section>

                    <section className="passport-card">
                        <div className="passport-card-heading">
                            <div className="passport-card-heading-icon"><Tractor size={20} /></div>
                            <h2>{t('cp_farming_prac') || 'Farming Practices'}</h2>
                        </div>
                        <div className="passport-practice-grid">
                            {practices.map((practice) => {
                                const Icon = practice.icon;
                                return (
                                    <article className="passport-practice" key={practice.label}>
                                        <div className="passport-practice-icon"><Icon size={20} /></div>
                                        <div>
                                            <div className="passport-practice-label">{practice.label}</div>
                                            <div className="passport-practice-value">{practice.value}</div>
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    </section>
                </div>

                <aside className="passport-card passport-blockchain" aria-label={t('blockchain_evidence') || 'Blockchain Traceability'}>
                    <div className="passport-card-heading">
                        <div className="passport-card-heading-icon"><ShieldCheck size={20} /></div>
                        <h2>{t('blockchain_evidence') || 'Blockchain Traceability'}</h2>
                    </div>

                    <div className="passport-qr-wrap">
                        {qrDataUrl ? (
                            <div className="passport-qr">
                                <img src={qrDataUrl} alt={t('crop_passport_qr_alt') || "Crop passport QR code"} />
                            </div>
                        ) : (
                            <div className="passport-qr-placeholder"><QrCode size={42} /></div>
                        )}
                        <div className="passport-verification-copy">
                            <strong>{verified ? 'Polygon Amoy' : (t('status_pending') || 'Pending verification')}</strong>
                            <span>
                                {verified
                                    ? (t('passport_verified') || 'Passport verified on-chain')
                                    : (t('no_passport_record') || 'Verification evidence is not available yet')}
                            </span>
                        </div>
                    </div>

                    {verified ? (
                        <div className="passport-evidence">
                            <div className="passport-evidence-row">
                                <span className="passport-evidence-label">{t('network_label') || 'Network'}</span>
                                <span className="passport-evidence-value">{passport.blockchainNetwork || 'Polygon Amoy'}</span>
                                <span />
                            </div>
                            <div className="passport-evidence-row">
                                <span className="passport-evidence-label">{t('contract_label') || 'Contract'}</span>
                                <span className="passport-evidence-value" title={passport.contractAddress || ''}>
                                    {passport.contractAddress || t('data_not_available')}
                                </span>
                                {passport.contractAddress ? (
                                    <button
                                        type="button"
                                        className="passport-copy-button"
                                        onClick={() => copyValue(passport.contractAddress, 'contract')}
                                        title={copied === 'contract' ? (t('copied_label') || 'Copied') : (t('copy_label') || 'Copy')}
                                    >
                                        <Copy size={14} />
                                    </button>
                                ) : <span />}
                            </div>
                            <div className="passport-evidence-row">
                                <span className="passport-evidence-label">{t('data_hash') || 'Data hash'}</span>
                                <span className="passport-evidence-value" title={passport.dataHash || ''}>
                                    {passport.dataHash || t('data_not_available')}
                                </span>
                                {passport.dataHash ? (
                                    <button
                                        type="button"
                                        className="passport-copy-button"
                                        onClick={() => copyValue(passport.dataHash, 'data')}
                                        title={copied === 'data' ? (t('copied_label') || 'Copied') : (t('copy_label') || 'Copy')}
                                    >
                                        <Copy size={14} />
                                    </button>
                                ) : <span />}
                            </div>
                            <div className="passport-evidence-row">
                                <span className="passport-evidence-label">{t('transaction_label') || 'Transaction'}</span>
                                <span className="passport-evidence-value" title={passport.blockchainTransactionHash || ''}>
                                    {passport.blockchainTransactionHash || t('data_not_available')}
                                </span>
                                {verificationUrl ? (
                                    <a
                                        className="passport-external-button"
                                        href={verificationUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        title="PolygonScan"
                                    >
                                        <ExternalLink size={14} />
                                    </a>
                                ) : <span />}
                            </div>
                        </div>
                    ) : (
                        <button
                            type="button"
                            className="passport-verify-button"
                            onClick={handleVerify}
                            disabled={verifying || !passport?.id}
                        >
                            <ShieldCheck size={18} />
                            {verifying ? (t('verifying') || 'Verifying') : (t('verify_on_blockchain') || 'Verify on Blockchain')}
                        </button>
                    )}
                </aside>
            </div>
        </main>
    );
}
