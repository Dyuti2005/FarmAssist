import React, { useState, useEffect } from 'react';
import { ArrowLeft, MapPin, Package, Calendar, ShieldCheck, Heart, User, Building, Plus, Minus, ShoppingCart } from 'lucide-react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { getProductImage } from '../../utils/imageMapper';
import { sanitizeProduct } from '../../utils/dataCleaner';
import { API_BASE_URL } from '../../services/apiConfig.js';
import { useLanguage } from '../../context/LanguageContext';
import { translateCategory, translateUnit } from '../../utils/i18nHelpers';
import { translateCropName, translatePersonName, translatePlaceName } from '../../utils/textTranslator.js';

export default function BuyerProductDetails() {
    const { t, lang, formatCurrency, formatNumber, formatMetric, formatDate } = useLanguage();
    const { id } = useParams();
    const navigate = useNavigate();
    const [product, setProduct] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [quantity, setQuantity] = useState(1);
    const [addingToCart, setAddingToCart] = useState(false);
    const [cartSuccess, setCartSuccess] = useState('');
    const [watchlisted, setWatchlisted] = useState(false);
    const [actionError, setActionError] = useState('');

    const token = localStorage.getItem('fc_token');

    useEffect(() => {
        const fetchProduct = async () => {
            try {
                const res = await fetch(`${API_BASE_URL}/api/marketplace/${id}`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const data = await res.json();

                if (data.success) {
                    setProduct(sanitizeProduct(data.product));
                } else {
                    setError(t('product_unavailable'));
                }
            } catch (e) {
                setError(t('network_product_error'));
                console.error(e);
            } finally {
                setLoading(false);
            }
        };
        fetchProduct();
    }, [id, token]);

    useEffect(() => {
        if (!id || !token) return;
        fetch(`${API_BASE_URL}/api/watchlist`, { headers: { Authorization: `Bearer ${token}` } })
            .then(async (response) => {
                const data = await response.json();
                if (response.ok && data.success) setWatchlisted(data.items.some((item) => item.productId === id));
            })
            .catch(() => {});
    }, [id, token]);

    const toggleWatchlist = async () => {
        setActionError('');
        try {
            const response = await fetch(`${API_BASE_URL}/api/watchlist${watchlisted ? `/${encodeURIComponent(id)}` : ''}`, {
                method: watchlisted ? 'DELETE' : 'POST',
                headers: { Authorization: `Bearer ${token}`, ...(watchlisted ? {} : { 'Content-Type': 'application/json' }) },
                ...(!watchlisted ? { body: JSON.stringify({ productId: id }) } : {})
            });
            const data = await response.json();
            if (!response.ok || !data.success) throw new Error(t('could_not_update_watchlist'));
            setWatchlisted((value) => !value);
        } catch (error) {
            setActionError(error.message);
        }
    };

    const handleAddToCart = async () => {
        if (!product || quantity <= 0) return;

        setAddingToCart(true);
        setCartSuccess('');

        try {
            const res = await fetch(`${API_BASE_URL}/api/cart`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    productId: product.id,
                    quantity: quantity
                })
            });
            const data = await res.json();
            if (res.ok && data.success) {
                setCartSuccess(t('cart_add_success'));
                setTimeout(() => navigate('/cart'), 1500);
            } else {
                setActionError(data.message || t('cart_add_failed'));
            }
        } catch (e) {
            setActionError(e.message || t('cart_connect_failed'));
        } finally {
            setAddingToCart(false);
        }
    };

    if (loading) {
        return (
            <div style={{ padding: '40px', color: 'var(--color-green-deep)', fontWeight: 600 }}>
                {t('loading_product_details')}
            </div>
        );
    }

    if (error || !product) {
        return (
            <div style={{ padding: '40px' }}>
                <Link to="/buyer/marketplace" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: 'var(--color-green-dark)', textDecoration: 'none', marginBottom: '24px', fontWeight: 600 }}>
                    <ArrowLeft size={20} /> {t('back_to_marketplace')}
                </Link>
                <div style={{ backgroundColor: '#FFEBEE', color: '#D32F2F', padding: '24px', borderRadius: '16px', fontWeight: 700 }}>
                    {error || t('product_not_found')}
                </div>
            </div>
        );
    }

    return (
        <div style={{ paddingBottom: '40px' }}>
            <Link to="/buyer/marketplace" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: 'var(--color-green-dark)', textDecoration: 'none', marginBottom: '24px', fontWeight: 600 }}>
                <ArrowLeft size={20} /> {t('back_to_marketplace')}
            </Link>

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(350px, 1fr) 1.5fr', gap: '32px' }}>
                {/* Left side: Image and Quick Actions */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                    <div style={{ width: '100%', height: '350px', borderRadius: '24px', overflow: 'hidden', position: 'relative', boxShadow: '0 4px 12px rgba(0,0,0,0.05)' }}>
                        <img src={getProductImage(product.title)} alt={product.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={(e) => { e.target.onerror = null; e.target.src = '/images/pulses.jpg'; }} />
                        <button type="button" onClick={toggleWatchlist} aria-label={watchlisted ? t('remove_watchlist') : t('add_watchlist')} style={{ position: 'absolute', top: '16px', right: '16px', backgroundColor: 'rgba(255,255,255,0.95)', padding: '12px', border: 0, borderRadius: '50%', cursor: 'pointer', boxShadow: '0 4px 8px rgba(0,0,0,0.1)' }}>
                            <Heart size={24} fill={watchlisted ? 'var(--color-green-primary)' : 'none'} color="var(--color-green-primary)" />
                        </button>
                        <div style={{ position: 'absolute', bottom: '16px', left: '16px', backgroundColor: 'var(--color-green-primary)', color: 'white', padding: '6px 16px', borderRadius: '12px', fontSize: '0.9rem', fontWeight: 800 }}>
                            {translateCategory(product.category, t)}
                        </div>
                    </div>
                </div>

                {/* Right side: Details */}
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '16px', marginBottom: '16px' }}>
                        <h1 style={{ color: 'var(--color-green-deep)', fontSize: '2.5rem', fontWeight: 900, lineHeight: 1.2, margin: 0 }}>{translateCropName(product.title, lang)}</h1>
                        {product.verified && <ShieldCheck size={32} color="var(--color-green-primary)" style={{ flexShrink: 0 }} title={t('passport_verified')} />}
                    </div>

                    <div style={{ color: 'var(--color-green-primary)', fontSize: '2rem', fontWeight: 900, marginBottom: '24px' }}>
                        {formatCurrency(product.price)} <span style={{ fontSize: '1.2rem', color: 'var(--color-green-dark)' }}>/ {translateUnit(product.unit, t)}</span>
                    </div>

                    <div style={{ backgroundColor: 'var(--color-white)', padding: '24px', borderRadius: '16px', border: '1px solid var(--color-green-very-light)', marginBottom: '32px', boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
                        <h3 style={{ color: 'var(--color-green-deep)', fontSize: '1.1rem', fontWeight: 800, marginBottom: '16px' }}>{t('product_details')}</h3>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                <Package size={20} color="var(--color-green-medium)" />
                                <div>
                                    <div style={{ fontSize: '0.8rem', color: 'var(--color-green-medium)', fontWeight: 600 }}>{t('available_quantity')}</div>
                                    <div style={{ fontSize: '1rem', color: 'var(--color-green-deep)', fontWeight: 700 }}>{formatNumber(product.quantity)} {translateUnit(product.unit, t)}</div>
                                </div>
                            </div>
                            <div><div style={{ fontSize: '0.8rem', color: 'var(--color-green-medium)', fontWeight: 600 }}>{t('crop')}</div><div style={{ color: 'var(--color-green-deep)', fontWeight: 700 }}>{translateCropName(product.cropName || product.title, lang)}</div></div>
                            <div><div style={{ fontSize: '0.8rem', color: 'var(--color-green-medium)', fontWeight: 600 }}>{t('availability')}</div><div style={{ color: 'var(--color-green-deep)', fontWeight: 700 }}>{t(product.status === 'AVAILABLE' ? 'in_stock' : 'out_of_stock')} · {formatNumber(product.quantity)} {translateUnit(product.unit, t)}</div></div>
                            <div><div style={{ fontSize: '0.8rem', color: 'var(--color-green-medium)', fontWeight: 600 }}>{t('cultivation_area')}</div><div style={{ color: 'var(--color-green-deep)', fontWeight: 700 }}>{product.cultivationArea != null ? `${formatNumber(product.cultivationArea)} ${t('acres')}` : t('not_provided')}</div></div>
                            <div><div style={{ fontSize: '0.8rem', color: 'var(--color-green-medium)', fontWeight: 600 }}>{t('soil_type')}</div><div style={{ color: 'var(--color-green-deep)', fontWeight: 700 }}>{product.soilType ? (t(`soil_${String(product.soilType).toLowerCase()}`) || product.soilType) : t('not_provided')}</div></div>
                            <div><div style={{ fontSize: '0.8rem', color: 'var(--color-green-medium)', fontWeight: 600 }}>{t('irrigation')}</div><div style={{ color: 'var(--color-green-deep)', fontWeight: 700 }}>{product.irrigationMethod ? (t(`irrigation_${String(product.irrigationMethod).toLowerCase()}`) || product.irrigationMethod) : t('not_provided')}</div></div>
                            <div><div style={{ fontSize: '0.8rem', color: 'var(--color-green-medium)', fontWeight: 600 }}>{t('growth_stage')}</div><div style={{ color: 'var(--color-green-deep)', fontWeight: 700 }}>{product.growthStage ? (t(`stage_${String(product.growthStage).toLowerCase().replaceAll(' ', '_')}`) || product.growthStage) : t('not_provided')}</div></div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                <Calendar size={20} color="var(--color-green-medium)" />
                                <div>
                                    <div style={{ fontSize: '0.8rem', color: 'var(--color-green-medium)', fontWeight: 600 }}>{t('harvest_date')}</div>
                                    <div style={{ fontSize: '1rem', color: 'var(--color-green-deep)', fontWeight: 700 }}>{!product.harvestDate || product.harvestDate === 'N/A' ? t('data_not_available') : formatDate(product.harvestDate)}</div>
                                </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                <Building size={20} color="var(--color-green-medium)" />
                                <div>
                                    <div style={{ fontSize: '0.8rem', color: 'var(--color-green-medium)', fontWeight: 600 }}>{t('crop_variety')}</div>
                                    <div style={{ fontSize: '1rem', color: 'var(--color-green-deep)', fontWeight: 700 }}>{product.variety === 'Standard' ? t('grade_standard') : (product.variety ? translateCropName(product.variety, lang) : t('not_provided'))}</div>
                                </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                <MapPin size={20} color="var(--color-green-medium)" />
                                <div>
                                    <div style={{ fontSize: '0.8rem', color: 'var(--color-green-medium)', fontWeight: 600 }}>{t('farm_location')}</div>
                                    <div style={{ fontSize: '1rem', color: 'var(--color-green-deep)', fontWeight: 700 }}>{!product.loc || product.loc === 'Unknown Location' ? t('data_not_available') : translatePlaceName(product.loc, lang)}</div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div style={{ backgroundColor: 'var(--color-bg-lightest)', padding: '24px', borderRadius: '16px', display: 'flex', alignItems: 'center', gap: '16px', border: '1px dashed var(--color-green-light)', marginBottom: '32px' }}>
                        <div style={{ width: 48, height: 48, borderRadius: '50%', backgroundColor: 'var(--color-green-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontWeight: 800 }}>
                            <User size={24} />
                        </div>
                        <div>
                            <div style={{ fontSize: '0.9rem', color: 'var(--color-green-medium)', fontWeight: 600 }}>{t('listed_by')}</div>
                            <div style={{ fontSize: '1.1rem', color: 'var(--color-green-deep)', fontWeight: 800 }}>{translatePersonName(product.farmer, lang)}</div>
                            <div style={{ fontSize: '0.8rem', color: 'var(--color-green-dark)', fontWeight: 500 }}>{t('farm_size')}: {product.farmSize ? formatMetric(product.farmSize) : t('not_provided')}</div>
                        </div>
                    </div>

                    {actionError && <div role="alert" style={{ color: '#A32222', background: '#FFEBEE', padding: 12, borderRadius: 10, marginBottom: 16 }}>{actionError}</div>}

                    {cartSuccess && (
                        <div style={{ backgroundColor: '#E8F5E9', color: '#2E7D32', padding: '16px', borderRadius: '12px', marginBottom: '24px', fontWeight: 700 }}>
                            {cartSuccess}
                        </div>
                    )}

                    <div style={{ display: 'flex', gap: '16px', alignItems: 'center', backgroundColor: 'var(--color-white)', padding: '24px', borderRadius: '16px', boxShadow: '0 4px 16px rgba(0,0,0,0.05)', border: '1px solid var(--color-green-very-light)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', backgroundColor: 'var(--color-bg-lightest)', borderRadius: '12px', border: '1px solid var(--color-green-very-light)', padding: '4px' }}>
                            <button onClick={() => setQuantity(Math.max(1, quantity - 1))} style={{ padding: '12px', border: 'none', backgroundColor: 'transparent', cursor: 'pointer', color: 'var(--color-green-deep)' }}><Minus size={20} /></button>
                            <div style={{ padding: '0 24px', fontWeight: 800, fontSize: '1.2rem', color: 'var(--color-green-deep)' }}>{formatNumber(quantity)}</div>
                            <button onClick={() => setQuantity(Math.min(product.quantity, quantity + 1))} style={{ padding: '12px', border: 'none', backgroundColor: 'transparent', cursor: 'pointer', color: 'var(--color-green-deep)' }}><Plus size={20} /></button>
                        </div>

                        <div style={{ fontSize: '1.4rem', fontWeight: 900, color: 'var(--color-green-deep)', padding: '0 16px', minWidth: '120px' }}>
                            {formatCurrency(quantity * product.price)}
                        </div>

                        <button onClick={handleAddToCart} disabled={addingToCart || product.status !== 'AVAILABLE' || product.quantity <= 0} style={{ flex: 1, padding: '16px', backgroundColor: 'var(--color-green-primary)', color: 'white', borderRadius: '12px', border: 'none', fontWeight: 800, fontSize: '1.1rem', cursor: addingToCart ? 'not-allowed' : 'pointer', boxShadow: '0 4px 12px rgba(22, 138, 74, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px', opacity: product.status === 'AVAILABLE' && product.quantity > 0 ? 1 : .55 }}>
                            <ShoppingCart size={20} /> {addingToCart ? t('adding') : t('add_to_cart')}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
