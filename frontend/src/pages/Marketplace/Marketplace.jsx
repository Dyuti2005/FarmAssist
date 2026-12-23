import React, { useState, useEffect } from 'react';
import { ArrowLeft, Plus, Trash2, Edit, Package, DollarSign, MapPin, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { API_BASE_URL } from '../../services/apiConfig.js';
import { useLanguage } from '../../context/LanguageContext';
import { translateUnit } from '../../utils/i18nHelpers';
import { translateCropName, translatePlaceName } from '../../utils/textTranslator.js';

const sampleListings = [
    { id: 'sample-wheat', cropKey: 'wheat', image: '/images/wheat.png', quantity: 1200, price: 28, qualityKey: 'grade_premium', location: 'Dharwad, Karnataka' },
    { id: 'sample-rice', cropKey: 'rice', image: '/images/rice.png', quantity: 850, price: 42, qualityKey: 'cp_grade_a', location: 'Mandya, Karnataka' },
    { id: 'sample-tomato', cropKey: 'tomato', image: '/images/tomato.png', quantity: 420, price: 24, qualityKey: 'cp_grade_a', location: 'Kolar, Karnataka' },
    { id: 'sample-pulses', cropKey: 'pulses', image: '/images/pulses.jpg', quantity: 650, price: 92, qualityKey: 'grade_premium', location: 'Kalaburagi, Karnataka' }
];

export default function Marketplace() {
    const { t, lang, formatNumber, formatCurrency } = useLanguage();
    const [products, setProducts] = useState([]);
    const [crops, setCrops] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [editingId, setEditingId] = useState(null);

    // Add product form state
    const [showForm, setShowForm] = useState(false);
    const [formData, setFormData] = useState({
        productName: '',
        quantity: '',
        price: '',
        unit: 'kg',
        cropId: ''
    });

    // Error state
    const [error, setError] = useState(null);
    const [notice, setNotice] = useState('');

    const token = localStorage.getItem('fc_token');

    const fetchMyProducts = async () => {
        setLoading(true);
        try {
            const res = await fetch(`${API_BASE_URL}/api/products/my`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(t('failed_load_listings'));
            setProducts(data.products);
        } catch (e) {
            setError(t('failed_load_listings'));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (!token) return;
        fetchMyProducts();
        fetch(`${API_BASE_URL}/api/crops`, { headers: { Authorization: `Bearer ${token}` } })
            .then(async (response) => {
                if (!response.ok) throw new Error(t('failed_load_crops'));
                setCrops(await response.json());
            })
            .catch((e) => setError(e.message));
    }, [token]);

    const handleCreate = async (e) => {
        e.preventDefault();
        setError(null);
        setNotice('');
        setSaving(true);

        try {
            const res = await fetch(`${API_BASE_URL}/api/products${editingId ? `/${editingId}` : ''}`, {
                method: editingId ? 'PUT' : 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    productName: formData.productName,
                    quantity: parseFloat(formData.quantity),
                    price: parseFloat(formData.price),
                    unit: formData.unit,
                    cropId: formData.cropId || null
                })
            });

            const data = await res.json();
            if (res.ok && data.success) {
                setFormData({ productName: '', quantity: '', price: '', unit: 'kg', cropId: '' });
                setShowForm(false);
                setEditingId(null);
                setNotice(editingId ? t('listing_updated') : t('listing_published'));
                await fetchMyProducts();
            } else {
                setError(t('failed_create_listing'));
            }
        } catch (e) {
            setError(t('network_error'));
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id) => {
        if (!window.confirm(t('confirm_delete_listing'))) return;

        try {
            const res = await fetch(`${API_BASE_URL}/api/products/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (res.ok && data.success) {
                setProducts(current => current.filter(p => p.id !== id));
                setNotice(t('listing_deleted'));
            } else {
                setError(t('failed_delete_listing'));
            }
        } catch (e) {
            console.error("Failed to delete", e);
        }
    };

    const handleToggleStatus = async (id, currentStatus) => {
        const newStatus = currentStatus === 'AVAILABLE' ? 'UNAVAILABLE' : 'AVAILABLE';
        try {
            const res = await fetch(`${API_BASE_URL}/api/products/${id}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ status: newStatus })
            });
            const data = await res.json();
            if (res.ok && data.success) {
                setProducts(current => current.map(p => p.id === id ? { ...p, status: newStatus } : p));
            } else {
                setError(t('failed_update_listing'));
            }
        } catch (e) {
            console.error("Failed to update status", e);
        }
    };

    const beginEdit = (product) => {
        setEditingId(product.id);
        setFormData({
            productName: product.productName,
            quantity: String(product.quantity),
            price: String(product.price),
            unit: product.unit,
            cropId: product.cropId || product.crop?.id || ''
        });
        setError(null);
        setNotice('');
        setShowForm(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const openNewForm = () => {
        setEditingId(null);
        setFormData({ productName: '', quantity: '', price: '', unit: 'kg', cropId: '' });
        setError(null);
        setNotice('');
        setShowForm(true);
    };

    return (
        <div className="farmer-marketplace-page" style={{ padding: '0 40px 40px', minHeight: '100vh', backgroundColor: 'var(--color-bg-lightest)', width: '100%', maxWidth: '1250px', margin: '0 auto', boxSizing: 'border-box' }}>
            <Link to="/dashboard" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: 'var(--color-green-dark)', textDecoration: 'none', marginBottom: '24px', fontWeight: 600 }}>
                <ArrowLeft size={20} /> {t('back_to_dashboard')}
            </Link>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
                <div>
                    <h1 style={{ color: 'var(--color-green-deep)', fontSize: '2rem', fontWeight: 900, marginBottom: '8px', letterSpacing: '-0.02em' }}>{t('produce_listings')}</h1>
                    <p style={{ color: 'var(--color-green-dark)', fontSize: '1.05rem', fontWeight: 500 }}>{t('produce_listings_desc')} {t('kg_and_per_kg')}</p>
                </div>
                {!showForm && (
                    <button onClick={openNewForm} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 24px', backgroundColor: 'var(--color-green-primary)', color: 'white', borderRadius: '12px', border: 'none', fontWeight: 700, fontSize: '1rem', cursor: 'pointer', boxShadow: '0 4px 12px rgba(22, 138, 74, 0.2)' }}>
                        <Plus size={20} /> {t('add_new_listing')}
                    </button>
                )}
            </div>

            {error && (
                <div style={{ backgroundColor: '#FFEBEE', color: '#D32F2F', padding: '16px', borderRadius: '12px', marginBottom: '24px', fontWeight: 700 }}>
                    {error}
                </div>
            )}
            {notice && <div role="status" style={{ backgroundColor: '#E8F5E9', color: '#2E7D32', padding: '14px 16px', borderRadius: '12px', marginBottom: '24px', fontWeight: 700 }}>{notice}</div>}

            {showForm && (
                <div style={{ backgroundColor: 'var(--color-white)', padding: '32px', borderRadius: '24px', boxShadow: '0 4px 16px rgba(0,0,0,0.03)', border: '1px solid var(--color-green-very-light)', marginBottom: '32px' }}>
                    <h2 style={{ color: 'var(--color-green-deep)', fontSize: '1.25rem', fontWeight: 800, marginBottom: '24px' }}>{editingId ? t('edit_marketplace_listing') : t('create_marketplace_listing')}</h2>
                    <form onSubmit={handleCreate} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                        <div style={{ gridColumn: '1 / -1' }}>
                            <label style={{ display: 'block', color: 'var(--color-green-dark)', fontWeight: 600, marginBottom: '8px' }}>{t('product_crop_name')}</label>
                            <input type="text" required value={formData.productName} onChange={e => setFormData({ ...formData, productName: e.target.value })} style={{ width: '100%', padding: '12px 16px', borderRadius: '12px', border: '1px solid var(--color-green-light)', backgroundColor: 'var(--color-bg-lightest)', color: 'var(--color-green-deep)', outline: 'none' }} placeholder={t('product_name_example')} />
                        </div>
                        <div style={{ gridColumn: '1 / -1' }}>
                            <label style={{ display: 'block', color: 'var(--color-green-dark)', fontWeight: 600, marginBottom: '8px' }}>{t('link_my_crops')}</label>
                            <select value={formData.cropId} onChange={e => {
                                const selected = crops.find(crop => crop.id === e.target.value);
                                setFormData(current => ({ ...current, cropId: e.target.value, productName: selected && !current.productName ? selected.cropName : current.productName }));
                            }} style={{ width: '100%', padding: '12px 16px', borderRadius: '12px', border: '1px solid var(--color-green-light)', backgroundColor: 'var(--color-bg-lightest)', color: 'var(--color-green-deep)' }}>
                                <option value="">{t('no_linked_crop')}</option>
                                {crops.map(crop => <option key={crop.id} value={crop.id}>{crop.cropName}{crop.variety ? ` — ${crop.variety}` : ''}</option>)}
                            </select>
                        </div>
                        <div>
                            <label style={{ display: 'block', color: 'var(--color-green-dark)', fontWeight: 600, marginBottom: '8px' }}>{t('available_quantity')}</label>
                            <input type="number" required min="1" step="0.5" value={formData.quantity} onChange={e => setFormData({ ...formData, quantity: e.target.value })} style={{ width: '100%', padding: '12px 16px', borderRadius: '12px', border: '1px solid var(--color-green-light)', backgroundColor: 'var(--color-bg-lightest)', color: 'var(--color-green-deep)', outline: 'none' }} placeholder={t('total_amount_placeholder')} />
                        </div>
                        <div>
                            <label style={{ display: 'block', color: 'var(--color-green-dark)', fontWeight: 600, marginBottom: '8px' }}>{t('unit')}</label>
                            <select value={formData.unit} onChange={e => setFormData({ ...formData, unit: e.target.value })} style={{ width: '100%', padding: '12px 16px', borderRadius: '12px', border: '1px solid var(--color-green-light)', backgroundColor: 'var(--color-bg-lightest)', color: 'var(--color-green-deep)', outline: 'none', appearance: 'none', cursor: 'pointer' }}>
                                <option value="kg">{t('kilograms')}</option>
                                <option value="tonnes">{t('tonnes')}</option>
                            </select>
                        </div>
                        <div>
                            <label style={{ display: 'block', color: 'var(--color-green-dark)', fontWeight: 600, marginBottom: '8px' }}>{t('price_per_selected_unit')} (₹/{translateUnit(formData.unit, t)})</label>
                            <input type="number" required min="0.01" step="0.01" value={formData.price} onChange={e => setFormData({ ...formData, price: e.target.value })} style={{ width: '100%', padding: '12px 16px', borderRadius: '12px', border: '1px solid var(--color-green-light)', backgroundColor: 'var(--color-bg-lightest)', color: 'var(--color-green-deep)', outline: 'none' }} placeholder={formatNumber(23, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} />
                        </div>

                        <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '16px', marginTop: '16px' }}>
                            <button type="button" onClick={() => { setShowForm(false); setEditingId(null); setError(null); }} style={{ padding: '12px 24px', backgroundColor: 'transparent', border: '2px solid var(--color-green-light)', borderRadius: '12px', color: 'var(--color-green-dark)', fontWeight: 700, cursor: 'pointer' }}>{t('cancel')}</button>
                            <button type="submit" disabled={saving} style={{ padding: '12px 32px', backgroundColor: 'var(--color-green-primary)', border: 'none', borderRadius: '12px', color: 'white', fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer' }}>
                                {saving ? t('save_failed') : t('publish_listing')}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {loading ? (
                <div style={{ color: 'var(--color-green-deep)', fontWeight: 600 }}>{t('loading_dashboard')}</div>
            ) : products.length === 0 ? (
                <section className="farmer-marketplace-samples">
                    <div className="farmer-marketplace-samples-heading">
                        <div>
                            <h2>{t('sample_marketplace_heading')}</h2>
                            <p>{t('sample_marketplace_description')}</p>
                        </div>
                    </div>
                    <div className="farmer-marketplace-sample-grid">
                        {sampleListings.map((listing) => (
                            <article className="farmer-marketplace-sample-card" key={listing.id}>
                                <div className="farmer-marketplace-sample-image">
                                    <img src={listing.image} alt={t(listing.cropKey)} loading="lazy" decoding="async" />
                                    <span>{t('sample_listing')}</span>
                                </div>
                                <div className="farmer-marketplace-sample-content">
                                    <div className="farmer-marketplace-sample-title">
                                        <h3>{t(listing.cropKey)}</h3>
                                        <span><ShieldCheck size={14} /> {t(listing.qualityKey)}</span>
                                    </div>
                                    <div className="farmer-marketplace-sample-metrics">
                                        <div>
                                            <span>{t('available_quantity')}</span>
                                            <strong>{formatNumber(listing.quantity)} {translateUnit('kg', t)}</strong>
                                        </div>
                                        <div>
                                            <span>{t('price_per_kg_label')}</span>
                                            <strong>{formatCurrency(listing.price)} / {translateUnit('kg', t)}</strong>
                                        </div>
                                    </div>
                                    <div className="farmer-marketplace-sample-location">
                                        <MapPin size={17} />
                                        <div>
                                            <span>{t('farm_location')}</span>
                                            <strong>{translatePlaceName(listing.location, lang)}</strong>
                                        </div>
                                    </div>
                                </div>
                            </article>
                        ))}
                    </div>
                </section>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '24px' }}>
                    {products.map(p => (
                        <div key={p.id} style={{ backgroundColor: 'var(--color-white)', padding: '24px', borderRadius: '20px', boxShadow: '0 4px 16px rgba(0,0,0,0.03)', border: '1px solid var(--color-green-very-light)', display: 'flex', flexDirection: 'column' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
                                <h3 style={{ margin: 0, color: 'var(--color-green-deep)', fontSize: '1.25rem', fontWeight: 800, lineHeight: 1.3 }}>{translateCropName(p.productName, lang)}</h3>
                                <div style={{
                                    padding: '4px 8px', borderRadius: '8px', fontSize: '0.75rem', fontWeight: 800,
                                    backgroundColor: p.status === 'AVAILABLE' ? 'rgba(22, 138, 74, 0.1)' : 'rgba(0,0,0,0.05)',
                                    color: p.status === 'AVAILABLE' ? 'var(--color-green-primary)' : 'var(--color-green-dark)'
                                }}>
                                    {p.status === 'AVAILABLE' ? t('in_stock') : t('out_of_stock')}
                                </div>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', flex: 1, marginBottom: '24px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--color-green-dark)', fontWeight: 600 }}>
                                    <Package size={18} color="var(--color-green-medium)" /> {formatNumber(p.quantity)} {translateUnit(p.unit, t)}
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--color-green-dark)', fontWeight: 600 }}>
                                    <DollarSign size={18} color="var(--color-green-medium)" /> {formatCurrency(p.price)} / {translateUnit(p.unit, t)}
                                </div>
                                {p.crop && <div style={{ color: 'var(--color-green-dark)', fontSize: '.9rem' }}>{t('crop')} : {translateCropName(p.crop.cropName, lang)}{p.crop.variety ? ` · ${translateCropName(p.crop.variety, lang)}` : ''}</div>}
                            </div>

                            <div style={{ display: 'flex', gap: '12px', borderTop: '1px solid var(--color-green-very-light)', paddingTop: '16px' }}>
                                <button onClick={() => beginEdit(p)} style={{ padding: '10px', backgroundColor: 'var(--color-bg-lightest)', color: 'var(--color-green-dark)', border: 'none', borderRadius: '10px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
                                    <Edit size={16} /> {t('edit')}
                                </button>
                                <button onClick={() => handleToggleStatus(p.id, p.status)} style={{ flex: 1, padding: '10px', backgroundColor: 'var(--color-bg-lightest)', color: 'var(--color-green-dark)', border: 'none', borderRadius: '10px', fontWeight: 700, cursor: 'pointer' }}>
                                    {p.status === 'AVAILABLE' ? t('mark_unavailable') : t('mark_available')}
                                </button>
                                <button onClick={() => handleDelete(p.id)} style={{ padding: '10px', backgroundColor: '#FFEBEE', color: '#D32F2F', border: 'none', borderRadius: '10px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }} title={t('delete_listing')}>
                                    <Trash2 size={18} />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
