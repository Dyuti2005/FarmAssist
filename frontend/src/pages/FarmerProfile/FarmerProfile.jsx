import React, { useState, useEffect } from 'react';
import { ArrowLeft, User, Phone, MapPin, Globe, Award, LogOut, ShieldCheck, Edit2, Leaf, Tractor, CalendarDays, Droplets, Ruler, Sprout } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { API_BASE_URL } from '../../services/apiConfig.js';
import { formatFarmSize } from '../../utils/farmSize.js';
import { cropProfileDefaults, farmerProfileDefaults } from '../../constants/farmerProfileDefaults.js';
import { translateCropName, translatePersonName, translatePlaceName } from '../../utils/textTranslator.js';

const formatDate = (value, lang) => {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleDateString(
        lang === 'kn' ? 'kn-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN',
        { day: 'numeric', month: 'short', year: 'numeric' }
    );
};

export default function FarmerProfile() {
    const { t, lang } = useLanguage();

    const [farmerData, setFarmerData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState('');

    useEffect(() => {
        const fetchProfile = async () => {
            try {
                const token = localStorage.getItem('fc_token');
                const pRes = await fetch(`${API_BASE_URL}/api/farmers/me`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (!pRes.ok) throw new Error(t('profile_load_failed'));
                const pData = await pRes.json();

                const cRes = await fetch(`${API_BASE_URL}/api/crops`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const cData = await cRes.json();
                const crops = Array.isArray(cData) ? cData : [];
                const selectedCrop = crops.find((crop) => crop.passports?.length > 0) || crops[0] || {};
                const crop = {
                    ...cropProfileDefaults,
                    ...selectedCrop,
                    id: selectedCrop.id || cropProfileDefaults.id,
                    cropName: selectedCrop.cropName || cropProfileDefaults.cropName,
                    variety: selectedCrop.variety || cropProfileDefaults.variety,
                    cultivationArea: selectedCrop.cultivationArea ?? cropProfileDefaults.cultivationArea,
                    soilType: selectedCrop.soilType || cropProfileDefaults.soilType,
                    irrigationMethod: selectedCrop.irrigationMethod || cropProfileDefaults.irrigationMethod,
                    status: selectedCrop.status || cropProfileDefaults.status,
                    sowingDate: selectedCrop.sowingDate || cropProfileDefaults.sowingDate,
                    expectedHarvestDate: selectedCrop.actualHarvestDate || selectedCrop.expectedHarvestDate || cropProfileDefaults.expectedHarvestDate
                };

                setFarmerData({
                    name: pData.user?.name || farmerProfileDefaults.name,
                    phone: pData.user?.phone || farmerProfileDefaults.phone,
                    location: pData.farmLocation || farmerProfileDefaults.location,
                    farmSize: formatFarmSize(pData.farmSize || farmerProfileDefaults.farmSize, t('acres') || 'acres'),
                    crop,
                    primaryCrop: crop.cropName,
                    language: pData.user?.language === 'kn' ? (lang === 'kn' ? 'ಕನ್ನಡ' : lang === 'hi' ? 'कन्नड़' : 'Kannada') : pData.user?.language === 'hi' ? (lang === 'hi' ? 'हिन्दी' : lang === 'kn' ? 'ಹಿಂದಿ' : 'Hindi') : (lang === 'kn' ? 'ಇಂಗ್ಲಿಷ್' : lang === 'hi' ? 'अंग्रेज़ी' : 'English'),
                    // Fallback to current year if createdAt doesn't exist on user directly (though prisma adds it)
                    joinDate: `${t('joined')} ` + (pData.user?.createdAt ? new Date(pData.user.createdAt).getFullYear() : '2024'),
                    certification: t('fp_verified_badge') || t('pr_verified')
                });
            } catch (e) {
                setErrorMsg(t('unable_load_farmer'));
            } finally {
                setLoading(false);
            }
        };
        fetchProfile();
    }, [t, lang]);

    if (loading) return <div style={{ padding: '12px 40px', textAlign: 'center', fontSize: '1.2rem', color: 'var(--color-green-deep)', fontWeight: 600 }}>{t('loading_farmer_data')}</div>;
    if (errorMsg) return <div style={{ padding: '12px 40px', textAlign: 'center', color: 'red', fontSize: '1.2rem', fontWeight: 600 }}>{errorMsg}</div>;

    const crop = farmerData.crop;
    const cropDetails = [
        { label: t('cp_batch') || 'Crop ID', value: crop.id, icon: Sprout },
        { label: t('cp_variety') || 'Variety', value: translateCropName(crop.variety, lang), icon: Leaf },
        { label: t('cultivation_area') || 'Cultivation area', value: formatFarmSize(crop.cultivationArea, t('acres') || 'acres'), icon: Ruler },
        { label: t('soil_type') || 'Soil type', value: t(`soil_${crop.soilType}`) || crop.soilType, icon: Tractor },
        { label: t('irrigation_method') || 'Irrigation method', value: t(`irrigation_${crop.irrigationMethod}`) || crop.irrigationMethod, icon: Droplets },
        { label: t('growth_stage') || 'Growth stage', value: t(`stage_${crop.status.toLowerCase().replaceAll(' ', '_')}`) || crop.status, icon: Leaf },
        { label: t('sowing_date') || 'Sowing date', value: formatDate(crop.sowingDate, lang), icon: CalendarDays },
        { label: t('expected_harvest_date') || 'Expected harvest date', value: formatDate(crop.actualHarvestDate || crop.expectedHarvestDate, lang), icon: CalendarDays }
    ];

    return (
        <div className="farmer-profile-page">
            <style>{`
                .farmer-profile-page {
                    width: 100%;
                    max-width: 1250px;
                    margin: 0 auto;
                    padding: 0 clamp(16px, 3vw, 40px) 100px;
                    color: var(--color-green-deep);
                    box-sizing: border-box;
                }
                .farmer-profile-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: flex-end;
                    flex-wrap: wrap;
                    gap: 20px;
                    margin-bottom: 24px;
                }
                .farmer-profile-heading-copy { display: flex; flex-direction: column; gap: 12px; }
                .farmer-profile-back {
                    display: inline-flex;
                    align-items: center;
                    gap: 8px;
                    color: var(--color-green-dark);
                    font-size: .95rem;
                    font-weight: 750;
                }
                .farmer-profile-heading h1 {
                    display: flex;
                    align-items: center;
                    gap: 10px;
                    margin: 0 0 6px;
                    color: var(--color-green-deep);
                    font-size: clamp(1.9rem, 4vw, 2.4rem);
                    font-weight: 900;
                    letter-spacing: -.03em;
                }
                .farmer-profile-heading p { margin: 0; color: var(--color-green-dark); line-height: 1.5; }
                .farmer-profile-edit {
                    display: inline-flex;
                    align-items: center;
                    gap: 8px;
                    padding: 11px 18px;
                    border: 1px solid var(--color-green-primary);
                    border-radius: 12px;
                    background: var(--color-white);
                    color: var(--color-green-primary);
                    font-size: .95rem;
                    font-weight: 800;
                    box-shadow: 0 4px 12px rgba(22, 138, 74, .08);
                }
                .farmer-profile-content { display: flex; flex-direction: column; gap: 20px; }
                .farmer-profile-overview {
                    display: grid;
                    grid-template-columns: minmax(240px, .75fr) minmax(0, 1.25fr);
                    gap: 20px;
                    align-items: stretch;
                }
                .farmer-profile-card {
                    min-width: 0;
                    padding: clamp(20px, 3vw, 30px);
                    border: 1px solid var(--color-green-very-light);
                    border-radius: 20px;
                    background: var(--color-white);
                    box-shadow: 0 8px 26px rgba(0, 90, 50, .055);
                }
                .farmer-profile-identity { display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
                .farmer-profile-avatar {
                    display: grid;
                    width: 92px;
                    height: 92px;
                    margin-bottom: 16px;
                    place-items: center;
                    border: 4px solid var(--color-white);
                    border-radius: 50%;
                    background: var(--color-green-very-light);
                    box-shadow: 0 4px 14px rgba(0, 90, 50, .12);
                }
                .farmer-profile-identity h2 { margin: 0 0 5px; font-size: 1.5rem; font-weight: 850; }
                .farmer-profile-joined { margin-bottom: 18px; color: var(--color-green-medium); font-size: .9rem; font-weight: 650; }
                .farmer-profile-verified {
                    display: inline-flex;
                    align-items: center;
                    gap: 7px;
                    padding: 9px 15px;
                    border: 1px solid var(--color-green-very-light);
                    border-radius: 999px;
                    background: #E6F4E1;
                    color: #168A4A;
                    font-size: .86rem;
                    font-weight: 800;
                }
                .farmer-profile-card-heading { margin: 0 0 18px; font-size: 1.15rem; font-weight: 850; }
                .farmer-profile-account-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(205px, 1fr)); gap: 12px; }
                .farmer-profile-info-row {
                    display: flex;
                    min-width: 0;
                    align-items: center;
                    justify-content: space-between;
                    gap: 10px;
                    padding: 13px;
                    border: 1px solid var(--color-green-very-light);
                    border-radius: 14px;
                    background: var(--color-bg-lightest);
                }
                .farmer-profile-info-copy { display: flex; min-width: 0; align-items: center; gap: 11px; }
                .farmer-profile-info-icon {
                    display: grid;
                    width: 40px;
                    height: 40px;
                    flex: 0 0 auto;
                    place-items: center;
                    border: 1px solid var(--color-green-very-light);
                    border-radius: 11px;
                    background: var(--color-white);
                    color: var(--color-green-primary);
                }
                .farmer-profile-info-label { margin-bottom: 3px; color: var(--color-green-dark); font-size: .82rem; font-weight: 750; }
                .farmer-profile-info-value { color: var(--color-green-deep); font-size: .9rem; font-weight: 750; overflow-wrap: anywhere; }
                .farmer-profile-change {
                    flex: 0 0 auto;
                    padding: 7px 10px;
                    border-radius: 8px;
                    background: var(--color-white);
                    color: var(--color-green-primary);
                    font-size: .8rem;
                    font-weight: 800;
                    box-shadow: 0 1px 3px rgba(0, 0, 0, .05);
                }
                .farmer-profile-summary-grid, .farmer-profile-crop-grid {
                    display: grid;
                    grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
                    gap: 12px;
                }
                .farmer-profile-detail-tile {
                    display: flex;
                    min-width: 0;
                    align-items: center;
                    gap: 13px;
                    padding: 16px;
                    border: 1px solid var(--color-green-very-light);
                    border-radius: 15px;
                    background: var(--color-bg-lightest);
                }
                .farmer-profile-detail-icon {
                    display: grid;
                    width: 42px;
                    height: 42px;
                    flex: 0 0 auto;
                    place-items: center;
                    border: 1px solid var(--color-green-very-light);
                    border-radius: 12px;
                    background: var(--color-white);
                    color: var(--color-green-primary);
                }
                .farmer-profile-detail-label { margin-bottom: 4px; color: var(--color-green-medium); font-size: .77rem; font-weight: 800; }
                .farmer-profile-detail-value { color: var(--color-green-deep); font-size: .98rem; font-weight: 850; overflow-wrap: anywhere; }
                .farmer-profile-crop-heading { display: flex; align-items: center; gap: 10px; margin-bottom: 18px; }
                .farmer-profile-crop-heading h3 { margin: 0; font-size: 1.15rem; font-weight: 850; }
                .farmer-profile-crop-heading p { margin: 3px 0 0; color: var(--color-green-dark); font-size: .88rem; }
                .farmer-profile-logout { display: flex; justify-content: flex-end; margin-top: 2px; }
                .farmer-profile-logout button {
                    display: inline-flex;
                    align-items: center;
                    gap: 10px;
                    padding: 13px 22px;
                    border: 1px solid #FFCDCD;
                    border-radius: 12px;
                    background: #FFF5F5;
                    color: #E53E3E;
                    font-size: .98rem;
                    font-weight: 800;
                }
                @media (max-width: 860px) {
                    .farmer-profile-overview { grid-template-columns: 1fr; }
                }
                @media (max-width: 560px) {
                    .farmer-profile-header { align-items: stretch; }
                    .farmer-profile-edit { justify-content: center; }
                    .farmer-profile-account-list, .farmer-profile-summary-grid, .farmer-profile-crop-grid { grid-template-columns: 1fr; }
                    .farmer-profile-card { padding: 19px; }
                    .farmer-profile-info-row { flex-wrap: wrap; }
                    .farmer-profile-logout button { width: 100%; justify-content: center; }
                }
            `}</style>

            <header className="farmer-profile-header">
                <div className="farmer-profile-heading-copy">
                    <Link to="/dashboard" className="farmer-profile-back">
                        <ArrowLeft size={18} /> {t('back_to_dashboard') || 'Back to Dashboard'}
                    </Link>
                    <div className="farmer-profile-heading">
                        <h1>{t('pr_title') || 'My Profile'} <User size={26} color="var(--color-green-primary)" /></h1>
                        <p>
                            {t('pr_manage') || 'Manage your personal and farm information'}
                        </p>
                    </div>
                </div>
                <button className="farmer-profile-edit">
                    <Edit2 size={18} /> {t('pr_edit') || 'Edit Profile'}
                </button>
            </header>

            <div className="farmer-profile-content">

                {/* Top Row: Profile & Account */}
                <div className="farmer-profile-overview">

                    {/* Profile Card */}
                    <div className="farmer-profile-card farmer-profile-identity">
                        <div className="farmer-profile-avatar">
                            <User size={44} color="var(--color-green-primary)" />
                        </div>
                        <h2>{translatePersonName(farmerData.name, lang)}</h2>
                        <div className="farmer-profile-joined">{farmerData.joinDate}</div>

                        <div className="farmer-profile-verified">
                            <Award size={18} /> {t('pr_verified') || "Verified Farmer"}
                        </div>
                    </div>

                    {/* Account Info */}
                    <div className="farmer-profile-card">
                        <h3 className="farmer-profile-card-heading">{t('pr_act_info') || 'Account Information'}</h3>
                        <div className="farmer-profile-account-list">

                            <div className="farmer-profile-info-row">
                                <div className="farmer-profile-info-copy">
                                    <div className="farmer-profile-info-icon"><Phone size={19} /></div>
                                    <div>
                                        <div className="farmer-profile-info-label">{t('pr_phone') || 'Phone Number'}</div>
                                        <div className="farmer-profile-info-value">{farmerData.phone}</div>
                                    </div>
                                </div>
                            </div>

                            <div className="farmer-profile-info-row">
                                <div className="farmer-profile-info-copy">
                                    <div className="farmer-profile-info-icon"><Globe size={19} /></div>
                                    <div>
                                        <div className="farmer-profile-info-label">{t('language') || 'Language'}</div>
                                        <div className="farmer-profile-info-value">{farmerData.language}</div>
                                    </div>
                                </div>
                                <button className="farmer-profile-change">{t('pr_change') || 'Change'}</button>
                            </div>

                            <div className="farmer-profile-info-row">
                                <div className="farmer-profile-info-copy">
                                    <div className="farmer-profile-info-icon"><ShieldCheck size={19} /></div>
                                    <div>
                                        <div className="farmer-profile-info-label">{t('pr_sec_status') || 'Account Security'}</div>
                                        <div className="farmer-profile-info-value">{t('pr_verified_sec') || 'Verified & Secured'}</div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Bottom Row: Farm Info */}
                <section className="farmer-profile-card">
                    <h3 className="farmer-profile-card-heading">{t('pr_farm_info') || 'Farm Information'}</h3>
                    <div className="farmer-profile-summary-grid">

                        <div className="farmer-profile-detail-tile">
                            <div className="farmer-profile-detail-icon"><Tractor size={21} /></div>
                            <div>
                                <div className="farmer-profile-detail-label">{t('farm_size') || 'Farm Size'}</div>
                                <div className="farmer-profile-detail-value">{farmerData.farmSize}</div>
                            </div>
                        </div>

                        <div className="farmer-profile-detail-tile">
                            <div className="farmer-profile-detail-icon"><Leaf size={21} /></div>
                            <div>
                                <div className="farmer-profile-detail-label">{t('primary_crop') || 'Primary Crop'}</div>
                                <div className="farmer-profile-detail-value">{translateCropName(farmerData.primaryCrop, lang)}</div>
                            </div>
                        </div>

                        <div className="farmer-profile-detail-tile">
                            <div className="farmer-profile-detail-icon"><MapPin size={21} /></div>
                            <div>
                                <div className="farmer-profile-detail-label">{t('pr_primary_loc') || 'Farm Location'}</div>
                                <div className="farmer-profile-detail-value">{translatePlaceName(farmerData.location, lang)}</div>
                            </div>
                        </div>

                    </div>
                </section>

                <section className="farmer-profile-card">
                    <div className="farmer-profile-crop-heading">
                        <div className="farmer-profile-detail-icon"><Sprout size={21} /></div>
                        <div>
                            <h3>{translateCropName(crop.cropName, lang)} · {translateCropName(crop.variety, lang)}</h3>
                            <p>{t('cp_overview') || 'Crop Overview'}</p>
                        </div>
                    </div>
                    <div className="farmer-profile-crop-grid">
                        {cropDetails.map(({ label, value, icon: Icon }) => (
                            <div className="farmer-profile-detail-tile" key={label}>
                                <div className="farmer-profile-detail-icon"><Icon size={20} /></div>
                                <div>
                                    <div className="farmer-profile-detail-label">{label}</div>
                                    <div className="farmer-profile-detail-value">{value}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>

                {/* Logout Button */}
                <div className="farmer-profile-logout">
                    <button
                        onClick={() => {
                            localStorage.removeItem('fc_auth');
                            localStorage.removeItem('fc_role');
                            localStorage.removeItem('fc_token');
                            window.location.href = '/role-selection';
                        }}
                        >
                        <LogOut size={20} /> {t('pr_logout') || 'Log Out'}
                    </button>
                </div>

            </div>
        </div>
    );
}
