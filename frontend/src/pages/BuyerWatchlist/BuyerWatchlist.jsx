import React, { useCallback, useEffect, useState } from 'react';
import { Heart, MapPin, Package, Trash2, User } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { API_BASE_URL } from '../../services/apiConfig.js';
import { getProductImage } from '../../utils/imageMapper';
import { buyerDashboardSampleWatchlist } from '../../constants/buyerDashboardSamples.js';
import { getDateLocale, translateUnit } from '../../utils/i18nHelpers';
import { translateCropName, translatePersonName, translatePlaceName } from '../../utils/textTranslator.js';

export default function BuyerWatchlist() {
    const { t, lang } = useLanguage();
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const loadWatchlist = useCallback(async () => {
        setLoading(true);
        try {
            const response = await fetch(`${API_BASE_URL}/api/watchlist`, {
                headers: { Authorization: `Bearer ${localStorage.getItem('fc_token')}` }
            });
            const data = await response.json();
            if (!response.ok || !data.success) throw new Error(t('could_not_load_watchlist'));
            const loadedItems = data.items || [];
            setItems(loadedItems.length ? loadedItems : buyerDashboardSampleWatchlist);
            setError('');
        } catch (loadError) {
            setError(loadError.message);
            setItems(buyerDashboardSampleWatchlist);
        } finally {
            setLoading(false);
        }
    }, [t]);

    useEffect(() => { loadWatchlist(); }, [loadWatchlist]);

    const removeItem = async (productId) => {
        if (items.find((entry) => entry.productId === productId)?.isSample) {
            setItems((current) => current.filter((entry) => entry.productId !== productId));
            return;
        }

        try {
            const response = await fetch(`${API_BASE_URL}/api/watchlist/${encodeURIComponent(productId)}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${localStorage.getItem('fc_token')}` }
            });
            const data = await response.json();
            if (!response.ok || !data.success) throw new Error(t('could_not_remove_listing'));
            setItems((current) => current.filter((entry) => entry.productId !== productId));
        } catch (removeError) {
            setError(removeError.message);
        }
    };

    return (
        <main style={{ paddingBottom: 40 }}>
            <header style={{ marginBottom: 24 }}>
                <h1 style={{ color: 'var(--color-green-deep)', fontSize: '2rem', fontWeight: 900, marginBottom: 8 }}>{t('side_watchlist') || 'My Watchlist'}</h1>
                <p style={{ color: 'var(--color-green-dark)', fontWeight: 500 }}>{t('watchlist_desc') || 'Saved listings from the marketplace.'}</p>
            </header>
            {error && <div role="alert" style={{ padding: 14, marginBottom: 18, borderRadius: 12, color: '#A32222', background: '#FFEBEE' }}>{error}</div>}
            {loading ? <p>{t('loading_dashboard') || 'Loading...'}</p> : items.length === 0 ? (
                <div style={{ background: '#fff', border: '1px dashed var(--color-green-light)', borderRadius: 18, padding: 36, textAlign: 'center' }}>
                    <Heart size={30} color="var(--color-green-primary)" />
                    <h2 style={{ color: 'var(--color-green-deep)' }}>{t('watchlist_empty') || 'No saved listings yet'}</h2>
                    <p style={{ color: 'var(--color-green-dark)' }}>{t('watchlist_empty_desc') || 'Save products from the marketplace to find them here.'}</p>
                    <Link to="/buyer/marketplace" style={{ color: 'var(--color-green-deep)', fontWeight: 800 }}>{t('explore_marketplace') || 'Browse Marketplace'}</Link>
                </div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))', gap: 18 }}>
                    {items.map((entry) => {
                        const { productId, product, isSample } = entry;
                        const productUrl = isSample ? '/marketplace' : `/buyer/marketplace/${product.id}`;
                        const dateLocale = getDateLocale(lang);
                        const unitLabel = translateUnit(product.unit, t);
                        const availability = Number(product.quantity) > 0
                            ? `${Number(product.quantity).toLocaleString(dateLocale)} ${unitLabel} · ${t('available') || 'Available'}`
                            : `${Number(product.quantity || 0).toLocaleString(dateLocale)} ${unitLabel} · ${t('out_of_stock') || 'Out of stock'}`;
                        const location = product.farmer?.farmerProfile?.farmLocation ? translatePlaceName(product.farmer.farmerProfile.farmLocation, lang) : t('data_not_available');
                        const farmerName = product.farmer?.name ? translatePersonName(product.farmer.name, lang) : t('data_not_available');
                        return (
                            <article key={productId} style={{ overflow: 'hidden', background: '#fff', border: '1px solid var(--color-green-very-light)', borderRadius: 16, boxShadow: '0 4px 14px rgba(0, 90, 50, .04)' }}>
                                <Link to={productUrl} style={{ color: 'inherit', textDecoration: 'none' }}>
                                    <img src={getProductImage(product.productName)} alt={translateCropName(product.productName, lang)} style={{ width: '100%', height: 170, objectFit: 'cover' }} />
                                </Link>
                                <div style={{ padding: 18 }}>
                                    <h2 style={{ margin: '0 0 8px', color: 'var(--color-green-deep)', fontSize: '1.15rem' }}>{translateCropName(product.productName, lang)}{product.crop?.variety ? ` · ${translateCropName(product.crop.variety, lang)}` : ''}</h2>
                                    <div style={{ color: 'var(--color-green-primary)', fontWeight: 850, marginBottom: 12 }}>₹{Number(product.price).toLocaleString(dateLocale)} / {unitLabel}</div>
                                    <div style={{ display: 'grid', gap: 9, color: 'var(--color-green-dark)', fontSize: '.9rem' }}>
                                        <span><Package size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />{availability}</span>
                                        <span><User size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />{farmerName}</span>
                                        <span><MapPin size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />{location}</span>
                                    </div>
                                    {isSample && <span style={{ display: 'inline-block', marginTop: 12, color: 'var(--color-green-dark)', background: 'var(--color-green-very-light)', padding: '4px 8px', borderRadius: 8, fontSize: '.7rem', fontWeight: 750 }}>{t('sample_listing') || 'Sample'}</span>}
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 }}>
                                        <Link to={productUrl} style={{ color: 'var(--color-green-deep)', fontWeight: 800 }}>{isSample ? t('explore_marketplace') || 'Browse Marketplace' : t('view_details') || 'View Details'}</Link>
                                        <button type="button" title={t('remove_watchlist') || 'Remove from watchlist'} onClick={() => removeItem(productId)} style={{ border: 0, borderRadius: 9, padding: 9, background: '#FFEBEE', color: '#A32222', cursor: 'pointer' }}><Trash2 size={17} /></button>
                                    </div>
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}
        </main>
    );
}