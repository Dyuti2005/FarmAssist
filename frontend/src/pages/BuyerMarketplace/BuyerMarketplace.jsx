import React, { useState, useEffect } from 'react';
import { Search, Filter, Heart, MapPin, Package, SlidersHorizontal, ShieldCheck, Calendar } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { getProductImage } from '../../utils/imageMapper';
import { sanitizeProductsList } from '../../utils/dataCleaner';
import { useLanguage } from '../../context/LanguageContext';
import { API_BASE_URL } from '../../services/apiConfig.js';
import { translateCategory, translateUnit } from '../../utils/i18nHelpers';
import { translateCropName, translatePersonName, translatePlaceName } from '../../utils/textTranslator.js';

export default function BuyerMarketplace() {
    const { t, lang, formatCurrency, formatNumber, formatMetric, formatDate } = useLanguage();
    const [search, setSearch] = useState('');
    const [category, setCategory] = useState('All');
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [reloadKey, setReloadKey] = useState(0);
    const [watchlistedIds, setWatchlistedIds] = useState(new Set());
    const [actionError, setActionError] = useState('');
    const navigate = useNavigate();

    const categories = ['All', 'Grains', 'Pulses', 'Spices', 'Oilseeds', 'Fruits & Veg'];

    useEffect(() => {
        const controller = new AbortController();
        const fetchMarketplace = async () => {
            setLoading(true);
            setLoadError('');
            try {
                const token = localStorage.getItem('fc_token');
                let url = `${API_BASE_URL}/api/marketplace?category=${encodeURIComponent(category)}`;
                if (search.trim()) {
                    url += `&search=${encodeURIComponent(search.trim())}`;
                }

                const res = await fetch(url, {
                    headers: { Authorization: `Bearer ${token}` },
                    signal: controller.signal
                });
                const data = await res.json();
                if (!res.ok || !data.success) throw new Error(data.message || t('failed_load_listings'));
                setProducts(sanitizeProductsList(data.products));
            } catch (error) {
                if (error.name !== 'AbortError') {
                    console.error('Fetch marketplace failed:', error);
                    setLoadError(error.message || t('failed_load_listings'));
                    setProducts([]);
                }
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        };

        const debounce = setTimeout(() => {
            fetchMarketplace();
        }, 300);
        return () => {
            clearTimeout(debounce);
            controller.abort();
        };
    }, [search, category, reloadKey]);

    useEffect(() => {
        const token = localStorage.getItem('fc_token');
        fetch(`${API_BASE_URL}/api/watchlist`, { headers: { Authorization: `Bearer ${token}` } })
            .then(async (response) => {
                const data = await response.json();
                if (response.ok && data.success) setWatchlistedIds(new Set(data.items.map((item) => item.productId)));
            })
            .catch(() => {});
    }, []);

    const toggleWatchlist = async (productId) => {
        const token = localStorage.getItem('fc_token');
        const isSaved = watchlistedIds.has(productId);
        setActionError('');
        try {
            const response = await fetch(`${API_BASE_URL}/api/watchlist${isSaved ? `/${encodeURIComponent(productId)}` : ''}`, {
                method: isSaved ? 'DELETE' : 'POST',
                headers: { Authorization: `Bearer ${token}`, ...(isSaved ? {} : { 'Content-Type': 'application/json' }) },
                ...(!isSaved ? { body: JSON.stringify({ productId }) } : {})
            });
            const data = await response.json();
            if (!response.ok || !data.success) throw new Error(t('could_not_update_watchlist'));
            setWatchlistedIds((current) => {
                const next = new Set(current);
                if (isSaved) next.delete(productId);
                else next.add(productId);
                return next;
            });
        } catch (error) {
            setActionError(error.message);
        }
    };

    const addToCart = async (item) => {
        setActionError('');
        try {
            const response = await fetch(`${API_BASE_URL}/api/cart`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${localStorage.getItem('fc_token')}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ productId: item.id, quantity: Math.min(1, item.quantity) })
            });
            const data = await response.json();
            if (!response.ok || !data.success) throw new Error(t('could_not_add_cart'));
            navigate('/cart');
        } catch (error) {
            setActionError(error.message);
        }
    };

    const filtered = products;

    return (
        <div style={{ paddingBottom: '40px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
                <div>
                    <h1 style={{ color: 'var(--color-green-deep)', fontSize: '2rem', fontWeight: 900, marginBottom: '8px', letterSpacing: '-0.02em' }}>{t('browse_produce') || 'Browse Produce'}</h1>
                    <p style={{ color: 'var(--color-green-dark)', fontSize: '1.05rem', fontWeight: 500 }}>{t('browse_produce_desc') || 'Discover quality agricultural produce direct from farmers.'}</p>
                </div>
            </div>
            {actionError && <div role="alert" style={{ marginBottom: 18, padding: 12, borderRadius: 10, background: '#FFEBEE', color: '#A32222' }}>{actionError}</div>}

            <div style={{ display: 'flex', gap: '20px', marginBottom: '32px' }}>
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', backgroundColor: 'var(--color-white)', padding: '12px 20px', borderRadius: '12px', border: '1px solid var(--color-green-very-light)', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
                    <Search color="var(--color-green-medium)" size={20} />
                    <input
                        type="text"
                        placeholder={t('search_produce_placeholder') || 'Search for wheat, rice, spices...'}
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        style={{ border: 'none', outline: 'none', width: '100%', marginLeft: '12px', fontSize: '0.95rem', color: 'var(--color-green-deep)' }}
                    />
                </div>
                <button style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 24px', backgroundColor: 'var(--color-white)', border: '1px solid var(--color-green-very-light)', borderRadius: '12px', color: 'var(--color-green-dark)', fontWeight: 600, cursor: 'pointer', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
                    <SlidersHorizontal size={18} /> {t('filters') || 'Filters'}
                </button>
            </div>

            <div style={{ display: 'flex', gap: '12px', marginBottom: '32px', overflowX: 'auto', paddingBottom: '8px' }}>
                {categories.map((c, i) => (
                    <button
                        key={i}
                        onClick={() => setCategory(c)}
                        style={{
                            padding: '8px 20px',
                            borderRadius: '20px',
                            border: category === c ? 'none' : '1px solid var(--color-green-very-light)',
                            backgroundColor: category === c ? 'var(--color-green-primary)' : 'var(--color-white)',
                            color: category === c ? 'var(--color-white)' : 'var(--color-green-dark)',
                            fontWeight: 700,
                            cursor: 'pointer',
                            whiteSpace: 'nowrap',
                            transition: 'all 0.2s'
                        }}>
                        {t(`cat_${c.toLowerCase().replace(/ & /g, '_').replace(/ /g, '_')}`) || c}
                    </button>
                ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '24px' }}>
                {loading ? <div role="status" style={{ color: 'var(--color-green-deep)', fontWeight: 600 }}>{t('loading_marketplace') || 'Loading marketplace...'}</div> :
                    loadError ? <div role="alert" style={{ color: '#A32222', background: '#FFEBEE', padding: 16, borderRadius: 12 }}>
                        <p style={{ marginBottom: 12 }}>{loadError}</p>
                        <button type="button" onClick={() => setReloadKey((key) => key + 1)} style={{ color: 'var(--color-green-deep)', fontWeight: 700 }}>{t('retry') || 'Try again'}</button>
                    </div> :
                    filtered.length === 0 ? <div style={{ color: 'var(--color-green-dark)' }}>{t('no_marketplace_products') || 'No products found matching your active filters.'}</div> :
                        filtered.map(item => (
                            <div key={item.id} style={{ border: '1px solid var(--color-green-very-light)', borderRadius: '16px', padding: '16px', display: 'flex', flexDirection: 'column', backgroundColor: 'var(--color-white)', transition: 'transform 0.2s' }}>
                                <div style={{ width: '100%', height: '160px', borderRadius: '12px', overflow: 'hidden', marginBottom: '16px', position: 'relative' }}>
                                    <img src={getProductImage(item.title)} alt={item.title} onError={(e) => { e.target.onerror = null; e.target.src = '/images/pulses.jpg'; }} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                    <div style={{ position: 'absolute', top: '12px', left: '12px', backgroundColor: 'var(--color-green-primary)', color: 'white', padding: '4px 10px', borderRadius: '8px', fontSize: '0.75rem', fontWeight: 800 }}>
                                        {t('grade') || 'Grade'}: {item.grade ? (t(`grade_${item.grade.toLowerCase()}`) || translateCropName(item.grade, lang)) : '-'}
                                    </div>
                                    <button type="button" aria-label={watchlistedIds.has(item.id) ? t('remove_watchlist') : t('add_watchlist')} onClick={() => toggleWatchlist(item.id)} style={{ position: 'absolute', top: '12px', right: '12px', backgroundColor: 'rgba(255,255,255,0.95)', padding: '8px', border: 0, borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>
                                        <Heart size={18} fill={watchlistedIds.has(item.id) ? 'var(--color-green-primary)' : 'none'} color="var(--color-green-primary)" />
                                    </button>
                                </div>
                                <div style={{ flex: 1 }}>
                                    <div style={{ color: 'var(--color-green-medium)', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px', textTransform: 'uppercase' }}>{translateCategory(item.category, t)}</div>
                                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px', marginBottom: '8px' }}>
                                        <div style={{ color: 'var(--color-green-deep)', fontWeight: 800, fontSize: '1.1rem', lineHeight: 1.3 }}>{translateCropName(item.title, lang)}</div>
                                        {item.verified && <ShieldCheck size={18} color="var(--color-green-primary)" style={{ flexShrink: 0 }} title={t('verified_produce') || "Verified Produce"} />}
                                    </div>
                                    <div style={{ color: 'var(--color-green-primary)', fontWeight: 900, fontSize: '1.3rem', marginBottom: '16px' }}>{item.priceValue != null ? `${formatCurrency(item.priceValue)}/${translateUnit(item.unit, t)}` : formatMetric(item.price)}</div>

                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '20px', padding: '12px', backgroundColor: 'var(--color-bg-lightest)', borderRadius: '8px' }}>
                                        <div style={{ color: 'var(--color-green-dark)', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                                            <Package size={16} color="var(--color-green-medium)" /> {item.quantity != null ? `${formatNumber(item.quantity)} ${translateUnit(item.unit, t)}` : formatMetric(item.qty)} {t('available') || 'available'}
                                        </div>
                                        <div style={{ color: 'var(--color-green-dark)', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                                            <MapPin size={16} color="var(--color-green-medium)" /> {!item.loc || item.loc === 'Unknown Location' ? t('data_not_available') : translatePlaceName(item.loc, lang)}
                                        </div>
                                        <div style={{ color: 'var(--color-green-dark)', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                                            <div style={{ width: 16, height: 16, borderRadius: '50%', backgroundColor: 'var(--color-green-medium)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: 10 }}>F</div>
                                            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{translatePersonName(item.farmer, lang)}</span>
                                        </div>
                                        <div style={{ color: 'var(--color-green-dark)', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                                            <Calendar size={16} color="var(--color-green-medium)" /> {t('harvest') || 'Harvest'}: {!item.harvestDate || item.harvestDate === 'N/A' ? t('data_not_available') : formatDate(item.harvestDate)}
                                        </div>
                                    </div>
                                </div>
                                <div style={{ display: 'flex', gap: '8px' }}>
                                    <Link to={`/buyer/marketplace/${item.id}`} style={{ flex: 1, textAlign: 'center', backgroundColor: 'var(--color-white)', color: 'var(--color-green-deep)', padding: '10px', borderRadius: '10px', border: '2px solid var(--color-green-very-light)', fontWeight: 700, fontSize: '0.9rem', cursor: 'pointer', transition: 'background 0.2s', textDecoration: 'none' }}>
                                        {t('view_details') || 'View Details'}
                                    </Link>
                                    <button onClick={() => addToCart(item)} disabled={!item.quantity || item.quantity <= 0} style={{ flex: 1, textAlign: 'center', backgroundColor: 'var(--color-green-deep)', color: 'var(--color-white)', padding: '10px', borderRadius: '10px', border: 'none', fontWeight: 700, fontSize: '0.9rem', cursor: 'pointer', transition: 'background 0.2s', opacity: item.quantity > 0 ? 1 : .55 }}>
                                        {t('buy_now') || 'Buy Now'}
                                    </button>
                                </div>
                            </div>
                        ))}
            </div>
        </div >
    );
}
