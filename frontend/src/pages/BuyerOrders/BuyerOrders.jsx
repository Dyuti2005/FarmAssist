import React, { useState, useEffect } from 'react';
import { ArrowRight, Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { API_BASE_URL } from '../../services/apiConfig.js';
import { buyerDashboardSampleOrders } from '../../constants/buyerDashboardSamples.js';
import { translateUnit } from '../../utils/i18nHelpers';
import { translateCropName, translatePersonName } from '../../utils/textTranslator.js';

export default function BuyerOrders() {
    const { t, lang } = useLanguage();
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const fetchOrders = async () => {
            try {
                const token = localStorage.getItem('fc_token');
                const res = await fetch(`${API_BASE_URL}/api/orders`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const data = await res.json();
                if (!res.ok || !data.success) throw new Error(t('failed_load_orders'));
                setOrders(data.orders || []);
            } catch (e) {
                setError(e.message || 'Network error loading orders.');
            } finally {
                setLoading(false);
            }
        };
        fetchOrders();
    }, []);

    const getStatusStyle = (status) => {
        switch (status) {
            case 'PENDING': return { bg: '#FFF3E0', color: '#E65100' };
            case 'CONFIRMED': return { bg: '#E6F4E1', color: '#168A4A' };
            case 'PROCESSING': return { bg: '#E3F2FD', color: '#1565C0' };
            case 'DELIVERED':
            case 'COMPLETED': return { bg: '#E6F4E1', color: '#168A4A' };
            case 'CANCELLED':
            case 'REJECTED': return { bg: '#FFEBEE', color: '#D32F2F' };
            default: return { bg: '#E3F2FD', color: '#1565C0' };
        }
    };

    const displayedOrders = orders.length ? orders : buyerDashboardSampleOrders;
    const dateLocale = lang === 'kn' ? 'kn-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN';

    return (
        <div style={{ paddingBottom: '40px', maxWidth: '800px', margin: '0 auto' }}>
            <div style={{ marginBottom: '32px' }}>
                <h1 style={{ color: 'var(--color-green-deep)', fontSize: '2rem', fontWeight: 900, marginBottom: '8px', letterSpacing: '-0.02em' }}>{t('my_orders') || 'My Orders'}</h1>
                <p style={{ color: 'var(--color-green-dark)', fontSize: '1.05rem', fontWeight: 500 }}>{t('track_orders_desc') || 'Track and manage your agricultural purchases.'}</p>
            </div>

            {loading ? (
                <div style={{ color: 'var(--color-green-deep)', fontWeight: 600 }}>{t('loading_orders') || 'Loading orders...'}</div>
            ) : (
                <>
                    {error && <div role="alert" style={{ backgroundColor: '#FFEBEE', color: '#D32F2F', padding: '16px', borderRadius: '12px', fontWeight: 700, marginBottom: '16px' }}>{error}</div>}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    {displayedOrders.map((order) => {
                        const sStyle = getStatusStyle(order.status);
                        const orderItems = order.items?.map((item) => [
                            translateCropName(item.productName, lang),
                            `${Number(item.quantity).toLocaleString(dateLocale)} ${translateUnit(item.unit, t)}`,
                            item.farmerName ? translatePersonName(item.farmerName, lang) : null
                        ].filter(Boolean).join(' · ')).join(', ');
                        const orderDate = new Date(`${String(order.date).slice(0, 10)}T12:00:00`).toLocaleDateString(dateLocale, { day: 'numeric', month: 'short', year: 'numeric' });
                        return (
                            <div key={order.id} style={{ backgroundColor: 'var(--color-white)', padding: '24px', borderRadius: '16px', border: '1px solid var(--color-green-very-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '18px' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '4px' }}>
                                        <div style={{ fontWeight: 800, color: 'var(--color-green-primary)' }}>
                                            {order.displayId || order.id.slice(0, 8).toUpperCase()}
                                        </div>
                                        <div style={{ backgroundColor: sStyle.bg, color: sStyle.color, padding: '4px 10px', borderRadius: '8px', fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase' }}>
                                            {t(`status_${order.status.toLowerCase()}`) || order.status}
                                        </div>
                                        {order.isSample && <span style={{ color: 'var(--color-green-dark)', background: 'var(--color-green-very-light)', padding: '4px 8px', borderRadius: '8px', fontSize: '.7rem', fontWeight: 750 }}>{t('sample_listing') || 'Sample'}</span>}
                                    </div>
                                    <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--color-green-deep)' }}>
                                        {translateCropName(order.previewName, lang)} {order.itemCount > 1 ? `+ ${order.itemCount - 1} ${t('items_count_suffix')}` : ''}
                                    </div>
                                    {orderItems && <div style={{ color: 'var(--color-green-dark)', fontSize: '.9rem', fontWeight: 600 }}>{orderItems}</div>}
                                    <div style={{ color: 'var(--color-green-dark)', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <Clock size={14} /> {orderDate}
                                    </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
                                    <div style={{ textAlign: 'right' }}>
                                        <div style={{ fontSize: '0.8rem', color: 'var(--color-green-medium)', fontWeight: 600 }}>{t('total_value') || 'Total Value'}</div>
                                        <div style={{ fontSize: '1.3rem', fontWeight: 900, color: 'var(--color-green-deep)' }}>₹{Number(order.totalAmount).toLocaleString(dateLocale)}</div>
                                    </div>
                                    {!order.isSample && (
                                        <Link to={`/buyer/orders/${order.id}`} aria-label={t('order_details') || 'Order details'} style={{ backgroundColor: 'var(--color-bg-lightest)', color: 'var(--color-green-deep)', padding: '12px', borderRadius: '50%', textDecoration: 'none', border: '2px solid var(--color-green-very-light)', display: 'flex' }}>
                                            <ArrowRight size={20} />
                                        </Link>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                    </div>
                </>
            )}
        </div>
    );
}
