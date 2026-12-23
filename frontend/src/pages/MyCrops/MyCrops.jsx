import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, Droplets, Edit2, Leaf, MapPin, Plus, Sprout, Trash2 } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { API_BASE_URL } from '../../services/apiConfig.js';
import { translateCropName } from '../../utils/textTranslator.js';
import { getDateLocale } from '../../utils/i18nHelpers';
import { VoiceEnabledInput } from '../../components/common/VoiceMicButton';

const emptyForm = {
    cropName: '',
    variety: '',
    cultivationArea: '',
    sowingDate: '',
    soilType: '',
    irrigationMethod: '',
    status: '',
    expectedHarvestDate: ''
};

const stageOptions = [
    ['PLANTED', 'stage_planted'],
    ['SEEDLING', 'stage_seedling'],
    ['VEGETATIVE', 'stage_vegetative'],
    ['FLOWERING', 'stage_flowering'],
    ['FRUITING', 'stage_fruiting'],
    ['READY_TO_HARVEST', 'stage_ready_to_harvest'],
    ['HARVESTED', 'stage_harvested']
];
const soilOptions = ['clay', 'loamy', 'sandy', 'silty', 'black', 'red', 'other'];
const irrigationOptions = ['drip', 'sprinkler', 'furrow', 'flood', 'rainfed', 'other'];

const dateValue = (value) => value ? new Date(value).toISOString().slice(0, 10) : '';

export default function MyCrops() {
    const { t, lang, formatNumber } = useLanguage();
    const dateLocale = getDateLocale(lang);
    const [searchParams] = useSearchParams();
    const [crops, setCrops] = useState([]);
    const [form, setForm] = useState(emptyForm);
    const [editingId, setEditingId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [formOpen, setFormOpen] = useState(searchParams.get('action') === 'add');
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');

    const loadCrops = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const token = localStorage.getItem('fc_token');
            const response = await fetch(`${API_BASE_URL}/api/crops`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (!response.ok) throw new Error('load');
            setCrops(await response.json());
            return true;
        } catch {
            setError('crop_load_error');
            return false;
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadCrops();
    }, [loadCrops]);

    const openAddForm = () => {
        setEditingId(null);
        setForm(emptyForm);
        setError('');
        setNotice('');
        setFormOpen(true);
    };

    const beginEdit = (crop) => {
        setEditingId(crop.id);
        setForm({
            cropName: crop.cropName || '',
            variety: crop.variety || '',
            cultivationArea: crop.cultivationArea ?? '',
            sowingDate: dateValue(crop.sowingDate),
            soilType: crop.soilType || '',
            irrigationMethod: crop.irrigationMethod || '',
            status: crop.status || 'PLANTED',
            expectedHarvestDate: dateValue(crop.expectedHarvestDate)
        });
        setError('');
        setNotice('');
        setFormOpen(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleChange = (event) => {
        setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        setError('');
        setNotice('');
        if (!form.cropName.trim()) return setError(t('crop_name_required'));
        if (!form.cultivationArea || Number(form.cultivationArea) <= 0) return setError(t('crop_area_invalid'));
        if (!form.status) return setError(t('crop_stage_required'));
        if (form.sowingDate && form.expectedHarvestDate && form.expectedHarvestDate < form.sowingDate) {
            return setError(t('crop_dates_invalid'));
        }

        setSaving(true);
        try {
            const token = localStorage.getItem('fc_token');
            const payload = {
                ...form,
                cropName: form.cropName.trim(),
                variety: form.variety.trim() || null,
                cultivationArea: Number(form.cultivationArea),
                sowingDate: form.sowingDate ? `${form.sowingDate}T00:00:00.000Z` : null,
                expectedHarvestDate: form.expectedHarvestDate ? `${form.expectedHarvestDate}T00:00:00.000Z` : null,
                soilType: form.soilType || null,
                irrigationMethod: form.irrigationMethod || null
            };
            const response = await fetch(`${API_BASE_URL}/api/crops${editingId ? `/${editingId}` : ''}`, {
                method: editingId ? 'PUT' : 'POST',
                headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) {
                throw new Error(result.message || t('crop_save_error'));
            }
            const refreshed = await loadCrops();
            if (!refreshed && result.data) {
                setCrops((current) => [result.data, ...current.filter((crop) => crop.id !== result.data.id)]);
                setError(t('crop_load_error'));
            }
            setFormOpen(false);
            setForm(emptyForm);
            setEditingId(null);
            setNotice(editingId ? 'crop_update_success' : 'crop_save_success');
        } catch (saveError) {
            setError(saveError.message || t('crop_save_error'));
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (crop) => {
        if (!window.confirm(t('crop_delete_confirm'))) return;
        setError('');
        setNotice('');
        try {
            const response = await fetch(`${API_BASE_URL}/api/crops/${crop.id}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${localStorage.getItem('fc_token')}` }
            });
            if (response.status === 409) throw new Error(t('crop_delete_linked'));
            if (!response.ok) throw new Error(t('crop_save_error'));
            setCrops((current) => current.filter((item) => item.id !== crop.id));
            setNotice('crop_delete_success');
        } catch (deleteError) {
            setError(deleteError.message);
        }
    };

    const fieldStyle = {
        width: '100%', boxSizing: 'border-box', border: '1px solid #d5e4d8', borderRadius: '12px',
        padding: '13px 14px', color: 'var(--color-green-deep)', background: '#fff', fontSize: '1rem'
    };
    const labelStyle = { display: 'block', marginBottom: '7px', color: 'var(--color-green-deep)', fontWeight: 700, fontSize: '0.92rem' };
    const stageLabel = (status) => {
        const found = stageOptions.find(([value]) => value === status);
        return found ? t(found[1]) : status;
    };

    return (
        <main className="my-crops-page">
            <style>{`
                .my-crops-page { width: 100%; max-width: 1080px; margin: 0 auto; padding: 0 20px 110px; box-sizing: border-box; }
                .crop-form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; }
                .crop-record-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(270px, 1fr)); gap: 18px; }
                .crop-actions { display: flex; gap: 10px; flex-wrap: wrap; }
                @media (max-width: 600px) { .my-crops-page { padding: 0 14px 100px; } .crop-form-grid { grid-template-columns: 1fr; gap: 14px; } }
            `}</style>
            <Link to="/dashboard" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--color-green-dark)', textDecoration: 'none', fontWeight: 700, marginBottom: 18 }}>
                <ArrowLeft size={18} /> {t('back_to_dashboard') || 'Back to Dashboard'}
            </Link>

            <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap', marginBottom: 24 }}>
                <div>
                    <h1 style={{ margin: 0, color: 'var(--color-green-deep)', fontSize: 'clamp(1.6rem, 4vw, 2.2rem)', fontWeight: 850 }}>{t('my_crops')}</h1>
                    <p style={{ margin: '8px 0 0', color: 'var(--color-green-dark)', lineHeight: 1.5 }}>{t('crop_details_subtitle')}</p>
                </div>
                {!formOpen && <button type="button" onClick={openAddForm} style={{ display: 'inline-flex', gap: 9, alignItems: 'center', border: 0, borderRadius: 12, padding: '13px 18px', background: 'var(--color-green-deep)', color: '#fff', fontWeight: 800, cursor: 'pointer', fontSize: '0.98rem' }}><Plus size={19} /> {t('add_crop')}</button>}
            </header>

            {notice && <div role="status" style={{ background: '#eaf7ed', color: '#14532d', border: '1px solid #b7dfc0', padding: 13, borderRadius: 12, marginBottom: 16 }}>{t(notice) || notice}</div>}
            {error && <div role="alert" style={{ background: '#fff1f0', color: '#9f2d25', border: '1px solid #f1c4c0', padding: 13, borderRadius: 12, marginBottom: 16 }}>{t(error) || error}</div>}

            {formOpen && <section aria-labelledby="crop-form-title" style={{ background: '#fff', border: '1px solid var(--color-green-very-light)', borderRadius: 20, padding: 'clamp(18px, 4vw, 28px)', boxShadow: '0 8px 28px rgba(0, 70, 38, .06)', marginBottom: 28 }}>
                <h2 id="crop-form-title" style={{ margin: '0 0 22px', color: 'var(--color-green-deep)', fontSize: '1.25rem' }}>{t(editingId ? 'update_crop' : 'add_crop')}</h2>
                <form onSubmit={handleSubmit} noValidate>
                    <div className="crop-form-grid">
                        <label><span style={labelStyle}>{t('crop_name_label')} *</span><VoiceEnabledInput fieldType="crop" value={form.cropName} onChangeValue={(val) => setForm((current) => ({ ...current, cropName: val }))} style={fieldStyle} maxLength={100} /></label>
                        <label><span style={labelStyle}>{t('crop_variety_label')}</span><VoiceEnabledInput fieldType="text" value={form.variety} onChangeValue={(val) => setForm((current) => ({ ...current, variety: val }))} style={fieldStyle} maxLength={100} /></label>
                        <label><span style={labelStyle}>{t('cultivation_area')} *</span><input name="cultivationArea" type="number" min="0.01" step="0.01" value={form.cultivationArea} onChange={handleChange} style={fieldStyle} inputMode="decimal" /></label>
                        <label><span style={labelStyle}>{t('sowing_date')}</span><input name="sowingDate" type="date" value={form.sowingDate} onChange={handleChange} style={fieldStyle} /></label>
                        <label><span style={labelStyle}>{t('soil_type')}</span><select name="soilType" value={form.soilType} onChange={handleChange} style={fieldStyle}><option value="">{t('select_option')}</option>{soilOptions.map((option) => <option key={option} value={option}>{t(`soil_${option}`)}</option>)}</select></label>
                        <label><span style={labelStyle}>{t('irrigation_method')}</span><select name="irrigationMethod" value={form.irrigationMethod} onChange={handleChange} style={fieldStyle}><option value="">{t('select_option')}</option>{irrigationOptions.map((option) => <option key={option} value={option}>{t(`irrigation_${option}`)}</option>)}</select></label>
                        <label><span style={labelStyle}>{t('growth_stage')} *</span><select name="status" value={form.status} onChange={handleChange} style={fieldStyle}><option value="">{t('select_option')}</option>{form.status && !stageOptions.some(([value]) => value === form.status) && <option value={form.status}>{form.status}</option>}{stageOptions.map(([value, key]) => <option key={value} value={value}>{t(key)}</option>)}</select></label>
                        <label><span style={labelStyle}>{t('expected_harvest_date')}</span><input name="expectedHarvestDate" type="date" value={form.expectedHarvestDate} onChange={handleChange} style={fieldStyle} /></label>
                    </div>
                    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 24 }}>
                        <button disabled={saving} type="submit" style={{ border: 0, borderRadius: 12, padding: '13px 20px', background: 'var(--color-green-deep)', color: '#fff', fontWeight: 800, cursor: saving ? 'wait' : 'pointer', opacity: saving ? .7 : 1 }}>{t(saving ? 'loading_dashboard' : editingId ? 'update_crop' : 'save_crop')}</button>
                        <button type="button" onClick={() => { setFormOpen(false); setError(''); }} style={{ border: '1px solid #cbd9ce', borderRadius: 12, padding: '13px 20px', background: '#fff', color: 'var(--color-green-deep)', fontWeight: 750, cursor: 'pointer' }}>{t('cancel')}</button>
                    </div>
                </form>
            </section>}

            <section aria-label={t('my_crops')}>
                {loading ? <p style={{ textAlign: 'center', color: 'var(--color-green-dark)', padding: 32 }}>{t('loading_dashboard')}</p> : crops.length === 0 ? (
                    <div style={{ textAlign: 'center', background: '#fff', border: '1px dashed #b6d2bd', borderRadius: 22, padding: 'clamp(28px, 7vw, 56px) 20px' }}>
                        <div style={{ margin: '0 auto 16px', width: 62, height: 62, borderRadius: 20, background: '#edf7ef', display: 'grid', placeItems: 'center' }}><Sprout color="var(--color-green-primary)" size={32} /></div>
                        <h2 style={{ color: 'var(--color-green-deep)', margin: '0 0 10px' }}>{t('crop_empty_title')}</h2>
                        <p style={{ color: 'var(--color-green-dark)', maxWidth: 480, margin: '0 auto 22px', lineHeight: 1.6 }}>{t('crop_empty_desc')}</p>
                        {!formOpen && <button type="button" onClick={openAddForm} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, border: 0, borderRadius: 12, padding: '13px 18px', background: 'var(--color-green-deep)', color: '#fff', fontWeight: 800, cursor: 'pointer' }}><Plus size={18} /> {t('add_crop')}</button>}
                    </div>
                ) : <div className="crop-record-grid">{crops.map((crop) => (
                    <article key={crop.id} style={{ background: '#fff', border: '1px solid var(--color-green-very-light)', borderRadius: 18, padding: 20, boxShadow: '0 4px 16px rgba(0, 70, 38, .04)' }}>
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 17 }}>
                            <div style={{ background: '#edf7ef', width: 44, height: 44, borderRadius: 14, display: 'grid', placeItems: 'center', flexShrink: 0 }}><Leaf color="var(--color-green-primary)" size={22} /></div>
                            <div style={{ minWidth: 0, flex: 1 }}><h2 style={{ margin: 0, color: 'var(--color-green-deep)', fontSize: '1.15rem', overflowWrap: 'anywhere' }}>{translateCropName(crop.cropName, lang)}</h2><p style={{ margin: '5px 0 0', color: 'var(--color-green-dark)' }}>{crop.variety ? translateCropName(crop.variety, lang) : t('data_not_available')}</p></div>
                        </div>
                        <div style={{ display: 'grid', gap: 11, color: 'var(--color-green-dark)', fontSize: '.92rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}><MapPin size={16} /> {crop.cultivationArea != null ? `${formatNumber(crop.cultivationArea)} ${t('acres')}` : t('data_not_available')}</div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}><Sprout size={16} /> {stageLabel(crop.status)}</div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}><Droplets size={16} /> {crop.soilType ? t(`soil_${crop.soilType}`) || crop.soilType : t('data_not_available')} · {crop.irrigationMethod ? t(`irrigation_${crop.irrigationMethod}`) || crop.irrigationMethod : t('data_not_available')}</div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}><CalendarDays size={16} /> {crop.sowingDate ? new Date(crop.sowingDate).toLocaleDateString(dateLocale) : '—'} → {crop.expectedHarvestDate ? new Date(crop.expectedHarvestDate).toLocaleDateString(dateLocale) : '—'}</div>
                        </div>
                        <div className="crop-actions" style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid #edf2ee' }}>
                            <button type="button" onClick={() => beginEdit(crop)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: '1px solid #cbd9ce', borderRadius: 10, padding: '9px 12px', background: '#fff', color: 'var(--color-green-deep)', fontWeight: 750, cursor: 'pointer' }}><Edit2 size={15} /> {t('edit')}</button>
                            <button type="button" onClick={() => handleDelete(crop)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: '1px solid #f0c7c4', borderRadius: 10, padding: '9px 12px', background: '#fff', color: '#a43b34', fontWeight: 750, cursor: 'pointer' }}><Trash2 size={15} /> {t('delete')}</button>
                            <Link to={`/digital-twin?cropId=${encodeURIComponent(crop.id)}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: '1px solid #cbd9ce', borderRadius: 10, padding: '9px 12px', background: '#fff', color: 'var(--color-green-deep)', fontWeight: 750, textDecoration: 'none' }}>{t('view_digital_twin') || 'Digital Twin'}</Link>
                        </div>
                    </article>
                ))}</div>}
            </section>
        </main>
    );
}
