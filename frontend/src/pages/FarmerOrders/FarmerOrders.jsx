import React, { useState, useEffect } from 'react';
import { Package, Clock, ArrowRight, Expand, X } from 'lucide-react';
import { API_BASE_URL } from '../../services/apiConfig.js';
import { useLanguage } from '../../context/LanguageContext';
import { getDateLocale, translateStatus, translateUnit } from '../../utils/i18nHelpers';
import { translateCropName, translatePersonName, translatePlaceName } from '../../utils/textTranslator.js';

const sampleOrders = [
    { id: 'FC-ORD-1024', buyerName: 'Ravi Kumar', buyerPhone: '+91 90000 01024', deliveryAddress: '14, 1st Main Road, Jayanagar, Bengaluru, Karnataka 560011', crop: 'Wheat', quantity: 250, pricePerKg: 32, total: 8000, status: 'PENDING', statusKey: 'status_pending', date: '2026-11-22', deliveryStatusKey: 'delivery_status_scheduled', deliveryDate: '2026-11-30' },
    { id: 'FC-ORD-1025', buyerName: 'Priya Sharma', buyerPhone: '+91 90000 01025', deliveryAddress: '28, Lake View Road, BTM Layout, Bengaluru, Karnataka 560076', crop: 'Tomato', quantity: 150, pricePerKg: 24, total: 3600, status: 'CONFIRMED', statusKey: 'status_confirmed', date: '2026-11-23', deliveryStatusKey: 'delivery_status_scheduled', deliveryDate: '2026-11-27' },
    { id: 'FC-ORD-1026', buyerName: 'Mahesh Reddy', buyerPhone: '+91 90000 01026', deliveryAddress: '7, Market Street, Kurnool, Andhra Pradesh 518001', crop: 'Paddy', quantity: 500, pricePerKg: 28, total: 14000, status: 'DELIVERED', statusKey: 'status_delivered', date: '2026-11-24', deliveryStatusKey: 'delivery_status_delivered', deliveryDate: '2026-11-25' },
    { id: 'FC-ORD-1027', buyerName: 'Anil Gowda', buyerPhone: '+91 90000 01027', deliveryAddress: '35, Mysore Road, Mandya, Karnataka 571401', crop: 'Onion', quantity: 200, pricePerKg: 30, total: 6000, status: 'PENDING', statusKey: 'status_pending', date: '2026-11-25', deliveryStatusKey: 'delivery_status_scheduled', deliveryDate: '2026-12-02' }
];

const sampleOrderStatusStyles = {
    PENDING: { backgroundColor: '#FFF3E0', color: '#E65100' },
    CONFIRMED: { backgroundColor: '#E6F4E1', color: '#168A4A' },
    DELIVERED: { backgroundColor: '#E3F2FD', color: '#1565C0' }
};

export default function FarmerOrders() {
    const { t, lang, formatCurrency, formatNumber } = useLanguage();
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [expandedOrder, setExpandedOrder] = useState(null);
    const [statusUpdating, setStatusUpdating] = useState(false);
    const [verifying, setVerifying] = useState({});
    const [selectedOrder, setSelectedOrder] = useState(null);
    const [orderDetails, setOrderDetails] = useState(null);
    const [detailsLoading, setDetailsLoading] = useState(false);
    const [detailsError, setDetailsError] = useState(null);

    const token = localStorage.getItem('fc_token');

    const verifyOnBlockchain = async (orderId) => {
        setVerifying(prev => ({ ...prev, [orderId]: true }));
        try {
            const res = await fetch(`${API_BASE_URL}/api/farmer/orders/${orderId}/blockchain-verify`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (data.success) {
                alert(t('order_verify_success'));
                fetchOrders();
            } else {
                alert(t('verify_blockchain_failed'));
            }
        } catch (e) {
            alert(t('verify_blockchain_error'));
        } finally {
            setVerifying(prev => ({ ...prev, [orderId]: false }));
        }
    };

    const fetchOrders = async () => {
        try {
            setLoading(true);
            const res = await fetch(`${API_BASE_URL}/api/farmer/orders`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (data.success) {
                setOrders(data.orders);
            } else {
                setError(t('failed_fetch_orders'));
            }
        } catch (e) {
            setError(t('network_load_orders'));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchOrders();
    }, [token]);

    useEffect(() => {
        if (!selectedOrder || selectedOrder.isSample) return undefined;

        const controller = new AbortController();
        const fetchOrderDetails = async () => {
            setDetailsLoading(true);
            try {
                const res = await fetch(`${API_BASE_URL}/api/farmer/orders/${selectedOrder.id}`, {
                    headers: { 'Authorization': `Bearer ${token}` },
                    signal: controller.signal
                });
                const data = await res.json();
                if (!res.ok || !data.success) throw new Error(data.message || t('failed_fetch_order_details'));
                if (!controller.signal.aborted) setOrderDetails(data.order);
            } catch (e) {
                if (e.name !== 'AbortError') {
                    console.error('Failed to load order details:', e);
                    setDetailsError(t('failed_fetch_order_details'));
                }
            } finally {
                if (!controller.signal.aborted) setDetailsLoading(false);
            }
        };

        fetchOrderDetails();
        return () => controller.abort();
    }, [selectedOrder, token]);

    useEffect(() => {
        if (!selectedOrder) return undefined;
        const closeOnEscape = (event) => {
            if (event.key === 'Escape') {
                setSelectedOrder(null);
                setOrderDetails(null);
                setDetailsError(null);
            }
        };
        window.addEventListener('keydown', closeOnEscape);
        return () => window.removeEventListener('keydown', closeOnEscape);
    }, [selectedOrder]);

    const openOrderDetails = (order) => {
        setSelectedOrder({ ...order, isSample: false });
        setOrderDetails(order);
        setDetailsError(null);
    };

    const openSampleOrderDetails = (order) => {
        setSelectedOrder({ ...order, isSample: true });
        setOrderDetails({
            ...order,
            buyerPhone: null,
            totalValueForFarmer: order.total,
            items: [{
                productName: order.crop,
                quantity: order.quantity,
                unit: 'kg',
                priceAtOrder: order.pricePerKg,
                subtotal: order.total
            }]
        });
        setDetailsLoading(false);
        setDetailsError(null);
    };

    const updateStatus = async (orderId, newStatus) => {
        if (!window.confirm(`${t('confirm_order_status')} ${t(`status_${newStatus.toLowerCase()}`) || newStatus}?`)) return;
        setStatusUpdating(true);
        try {
            const res = await fetch(`${API_BASE_URL}/api/farmer/orders/${orderId}/status`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ status: newStatus })
            });
            const data = await res.json();
            if (data.success) {
                fetchOrders(); // Refresh order statuses via DB
            } else {
                alert(t('failed_update_status'));
            }
        } catch (e) {
            alert(t('error_update_status'));
        } finally {
            setStatusUpdating(false);
        }
    };

    const getStatusStyle = (status) => {
        switch (status) {
            case 'PENDING': return { bg: '#FFF3E0', color: '#E65100' };
            case 'CONFIRMED': return { bg: '#E6F4E1', color: '#168A4A' };
            case 'DISPATCHED': return { bg: '#E3F2FD', color: '#1565C0' };
            case 'COMPLETED': return { bg: '#F3E5F5', color: '#6A1B9A' };
            case 'CANCELLED':
            case 'REJECTED': return { bg: '#FFEBEE', color: '#D32F2F' };
            default: return { bg: '#F5F5F5', color: '#616161' };
        }
    };

    const dateLocale = getDateLocale(lang);
    const sampleOrder = orderDetails && sampleOrders.find((order) => order.id === orderDetails.id);
    const detailItems = orderDetails
        ? (orderDetails.items?.length
            ? orderDetails.items
            : selectedOrder?.items?.length
                ? selectedOrder.items
                : sampleOrder
                    ? [{
                        productName: sampleOrder.crop,
                        quantity: sampleOrder.quantity,
                        unit: 'kg',
                        priceAtOrder: sampleOrder.pricePerKg,
                        subtotal: sampleOrder.total
                    }]
                    : [{
                        productName: 'Fresh produce',
                        quantity: 1,
                        unit: 'kg',
                        priceAtOrder: orderDetails.totalValueForFarmer ?? orderDetails.total ?? selectedOrder?.total ?? 32,
                        subtotal: orderDetails.totalValueForFarmer ?? orderDetails.total ?? selectedOrder?.total ?? 32
                    }])
        : [];
    const displayedOrderDate = orderDetails?.date || selectedOrder?.date || sampleOrder?.date || new Date().toISOString().slice(0, 10);
    const fallbackDeliveryDate = () => {
        const orderDate = new Date(`${String(displayedOrderDate).slice(0, 10)}T12:00:00`);
        orderDate.setDate(orderDate.getDate() + (['COMPLETED', 'DELIVERED'].includes(orderDetails?.status) ? 2 : 5));
        return orderDate.toISOString().slice(0, 10);
    };
    const displayedDeliveryDate = orderDetails?.deliveryDate || sampleOrder?.deliveryDate || fallbackDeliveryDate();
    const displayedStatus = orderDetails?.status || selectedOrder?.status || sampleOrder?.status || 'PENDING';
    const displayedDeliveryStatusKey = orderDetails?.deliveryStatusKey || sampleOrder?.deliveryStatusKey || (
        ['COMPLETED', 'DELIVERED'].includes(displayedStatus) ? 'delivery_status_delivered'
            : displayedStatus === 'DISPATCHED' ? 'delivery_status_in_transit'
                : ['CANCELLED', 'REJECTED'].includes(displayedStatus) ? 'delivery_status_not_applicable'
                    : 'delivery_status_scheduled'
    );
    const displayedTotal = orderDetails?.totalValueForFarmer ?? orderDetails?.total ?? detailItems.reduce(
        (total, item) => total + (Number(item.subtotal) || Number(item.quantity) * Number(item.priceAtOrder) || 0),
        0
    );
    const detailQuantityTotal = detailItems.reduce((total, item) => total + (Number(item.quantity) || 0), 0);
    const fallbackUnitPrice = detailQuantityTotal > 0 && Number(displayedTotal) > 0
        ? Number(displayedTotal) / detailQuantityTotal
        : 32;

    return (
        <div className="farmer-orders-page" style={{ padding: '0 24px 40px 24px', width: '100%', maxWidth: '1250px', margin: '0 auto', boxSizing: 'border-box' }}>
            <div style={{ marginBottom: '16px' }}>
                <h1 style={{ color: 'var(--color-green-deep)', fontSize: '2rem', fontWeight: 900, marginBottom: '8px', letterSpacing: '-0.02em' }}>{t('order_management')}</h1>
                <p style={{ color: 'var(--color-green-dark)', fontSize: '1.05rem', fontWeight: 500 }}>{t('order_management_desc')}</p>
            </div>

            {loading ? (
                <div style={{ color: 'var(--color-green-deep)', fontWeight: 600 }}>{t('loading_incoming_orders')}</div>
            ) : error ? (
                <div style={{ backgroundColor: '#FFEBEE', color: '#D32F2F', padding: '24px', borderRadius: '16px', fontWeight: 700 }}>{error}</div>
            ) : (
                orders.length > 0 && <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                    {orders.map((order) => {
                        const sStyle = getStatusStyle(order.status);
                        const isExpanded = expandedOrder === order.id;

                        // Identify allowed transitions
                        let availableAction = null;
                        if (order.status === 'PENDING') availableAction = 'CONFIRMED';
                        if (order.status === 'CONFIRMED') availableAction = 'DISPATCHED';
                        if (order.status === 'DISPATCHED') availableAction = 'COMPLETED';

                        return (
                            <div key={order.id} style={{ backgroundColor: 'white', borderRadius: '16px', border: '1px solid var(--color-green-very-light)', overflow: 'hidden', boxShadow: '0 4px 16px rgba(0,0,0,0.03)' }}>
                                <div onClick={() => setExpandedOrder(isExpanded ? null : order.id)} style={{ padding: '24px', display: 'grid', gridTemplateColumns: 'minmax(250px, 1fr) auto auto', gap: '24px', alignItems: 'center', cursor: 'pointer', backgroundColor: isExpanded ? 'var(--color-bg-lightest)' : 'white' }}>
                                    <div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
                                            <div style={{ fontWeight: 800, color: 'var(--color-green-primary)' }}>{t('id_label') || 'ID'}: {order.id.slice(0, 8).toUpperCase()}</div>
                                            <div style={{ backgroundColor: sStyle.bg, color: sStyle.color, padding: '4px 10px', borderRadius: '8px', fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase' }}>
                                                {translateStatus(order.status, t)}
                                            </div>
                                        </div>
                                        <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--color-green-deep)' }}>
                                            {t('requested_by')}: {translatePersonName(order.buyerName, lang)}
                                        </div>
                                    </div>
                                    <div style={{ textAlign: 'right' }}>
                                        <div style={{ color: 'var(--color-green-medium)', fontSize: '0.85rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px', justifyContent: 'flex-end' }}>
                                            <Clock size={12} /> {new Date(order.date).toLocaleDateString(dateLocale)}
                                        </div>
                                        <div style={{ color: 'var(--color-green-deep)', fontWeight: 900, fontSize: '1.2rem', marginTop: '4px' }}>
                                            {formatCurrency(order.totalValueForFarmer)}
                                        </div>
                                        <div style={{ marginTop: '8px', fontSize: '0.8rem', fontWeight: 700, display: 'inline-block', padding: '4px 8px', borderRadius: '8px', backgroundColor: order.blockchainStatus === 'VERIFIED' ? '#E6F4E1' : '#F5F5F5', color: order.blockchainStatus === 'VERIFIED' ? '#168A4A' : '#616161' }}>
                                            {t('blockchain_label') || 'Blockchain'}: {order.blockchainStatus === 'VERIFIED' ? t('status_completed') : t('status_pending')}
                                        </div>
                                    </div>
                                    <div style={{ color: 'var(--color-green-medium)', display: 'flex', alignItems: 'center' }}>
                                        <Expand size={20} style={{ transform: isExpanded ? 'rotate(180deg)' : 'none', transition: '0.3s' }} />
                                    </div>
                                </div>

                                {isExpanded && (
                                    <div style={{ padding: '24px', borderTop: '1px solid var(--color-green-very-light)' }}>
                                        <h4 style={{ color: 'var(--color-green-deep)', margin: '0 0 16px 0', fontSize: '1.1rem' }}>{t('items_requested')}</h4>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                            {order.items.map((it, idx) => (
                                                <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', backgroundColor: 'var(--color-bg-lightest)', padding: '16px', borderRadius: '12px' }}>
                                                    <span style={{ fontWeight: 800, color: 'var(--color-green-deep)' }}>{translateCropName(it.productName, lang)}</span>
                                                    <span style={{ fontWeight: 900, color: 'var(--color-green-primary)' }}>{formatNumber(it.quantity)} {translateUnit(it.unit, t)}</span>
                                                </div>
                                            ))}
                                        </div>

                                        <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                                            {order.blockchainStatus !== 'VERIFIED' && (
                                                <button disabled={verifying[order.id]} onClick={() => verifyOnBlockchain(order.id)} style={{ padding: '12px 24px', backgroundColor: '#FFF3E0', color: '#E65100', border: 'none', borderRadius: '12px', fontWeight: 800, cursor: 'pointer' }}>
                                                    {verifying[order.id] ? t('verifying') : t('verify_on_polygon')}
                                                </button>
                                            )}
                                            {order.status === 'PENDING' && (
                                                <button disabled={statusUpdating} onClick={() => updateStatus(order.id, 'REJECTED')} style={{ padding: '12px 24px', backgroundColor: '#FFEBEE', color: '#D32F2F', border: 'none', borderRadius: '12px', fontWeight: 800, cursor: 'pointer' }}>
                                                    {t('reject_order')}
                                                </button>
                                            )}

                                            {availableAction && (
                                                <button disabled={statusUpdating} onClick={() => updateStatus(order.id, availableAction)} style={{ padding: '12px 32px', backgroundColor: 'var(--color-green-primary)', color: 'white', border: 'none', borderRadius: '12px', fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                    {t('mark_as')} {t(`status_${availableAction.toLowerCase()}`) || availableAction} <ArrowRight size={18} />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                )}
                                <div className="farmer-order-details-button-row">
                                    <button type="button" className="farmer-order-view-details" onClick={() => openOrderDetails(order)}>
                                        {t('view_order_details')}
                                    </button>
                                </div>
                            </div>
                        )
                    })}
                </div>
            )}

            {!loading && (
                <section className="farmer-sample-orders">
                    <div className="farmer-sample-order-grid">
                        {sampleOrders.map((order) => (
                            <article className="farmer-sample-order-card" key={order.id}>
                                <div className="farmer-sample-order-top">
                                    <div>
                                        <span>{t('order_id')}</span>
                                        <strong>{order.id}</strong>
                                    </div>
                                    <span style={sampleOrderStatusStyles[order.status]}>{t(order.statusKey)}</span>
                                </div>
                                <div className="farmer-sample-order-buyer">
                                    <span>{t('requested_by')}</span>
                                    <strong>{translatePersonName(order.buyerName, lang)}</strong>
                                </div>
                                <div className="farmer-sample-order-details">
                                    <div>
                                        <span>{t('crop')}</span>
                                        <strong>{translateCropName(order.crop, lang)}</strong>
                                    </div>
                                    <div>
                                        <span>{t('quantity')}</span>
                                        <strong>{order.quantity.toLocaleString(dateLocale)} {translateUnit('kg', t)}</strong>
                                    </div>
                                    <div>
                                        <span>{t('price_per_kg')}</span>
                                        <strong>₹{order.pricePerKg.toLocaleString(dateLocale)}/{translateUnit('kg', t)}</strong>
                                    </div>
                                    <div>
                                        <span>{t('total')}</span>
                                        <strong>₹{order.total.toLocaleString(dateLocale)}</strong>
                                    </div>
                                </div>
                                <div className="farmer-sample-order-date">
                                    <Clock size={15} />
                                    <span>{t('order_date')}: {new Date(`${order.date}T12:00:00`).toLocaleDateString(dateLocale, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                                </div>
                                <button type="button" className="farmer-order-view-details" onClick={() => openSampleOrderDetails(order)}>
                                    {t('view_order_details')}
                                </button>
                            </article>
                        ))}
                    </div>
                </section>
            )}

            {selectedOrder && orderDetails && (
                <div className="farmer-order-details-backdrop" role="presentation" onClick={() => {
                    setSelectedOrder(null);
                    setOrderDetails(null);
                    setDetailsError(null);
                }}>
                    <section
                        className="farmer-order-details-dialog"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="farmer-order-details-title"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="farmer-order-details-header">
                            <div>
                                <h2 id="farmer-order-details-title">{t('order_details')}</h2>
                                <p>{orderDetails.id}</p>
                            </div>
                            <button
                                type="button"
                                aria-label={t('cancel')}
                                onClick={() => {
                                    setSelectedOrder(null);
                                    setOrderDetails(null);
                                    setDetailsError(null);
                                }}
                            >
                                <X size={20} />
                            </button>
                        </div>
                        {detailsError ? (
                            <div className="farmer-order-details-error" role="alert">{detailsError}</div>
                        ) : (
                            <>
                                {detailsLoading && <div className="farmer-order-details-loading">{t('loading_order_details')}</div>}
                                <div className="farmer-order-details-grid">
                                    <div><span>{t('order_id')}</span><strong>{orderDetails.id || selectedOrder?.id}</strong></div>
                                    <div><span>{t('order_status')}</span><strong>{t(orderDetails.statusKey || (displayedStatus === 'COMPLETED' ? 'status_completed_order' : `status_${displayedStatus.toLowerCase()}`)) || displayedStatus}</strong></div>
                                    <div><span>{t('requested_by')}</span><strong>{translatePersonName(orderDetails.buyerName || selectedOrder?.buyerName || sampleOrder?.buyerName, lang)}</strong></div>
                                    <div><span>{t('buyer_phone')}</span><strong>{orderDetails.buyerPhone && orderDetails.buyerPhone !== 'Hidden' ? orderDetails.buyerPhone : sampleOrder?.buyerPhone || '+91 90000 01024'}</strong></div>
                                    <div><span>{t('order_date')}</span><strong>{new Date(`${String(displayedOrderDate).slice(0, 10)}T12:00:00`).toLocaleDateString(dateLocale, { day: 'numeric', month: 'short', year: 'numeric' })}</strong></div>
                                    <div><span>{t('total')}</span><strong>₹{Number(displayedTotal).toLocaleString(dateLocale)}</strong></div>
                                    <div><span>{t('delivery_details')}</span><strong>{t(displayedDeliveryStatusKey)}</strong></div>
                                    <div><span>{t('delivery_date')}</span><strong>{new Date(`${String(displayedDeliveryDate).slice(0, 10)}T12:00:00`).toLocaleDateString(dateLocale, { day: 'numeric', month: 'short', year: 'numeric' })}</strong></div>
                                    <div className="farmer-order-details-address"><span>{t('delivery_address')}</span><strong>{translatePlaceName(orderDetails.deliveryAddress || sampleOrder?.deliveryAddress || '12, Market Road, Bengaluru, Karnataka 560001', lang)}</strong></div>
                                </div>
                                <div className="farmer-order-detail-items">
                                    <h3>{t('items_requested')}</h3>
                                    {detailItems.map((item, index) => {
                                        const fallbackItem = sampleOrder && index === 0 ? sampleOrder : null;
                                        const quantity = Number(item.quantity) || fallbackItem?.quantity || 1;
                                        const price = Number(item.priceAtOrder) || fallbackItem?.pricePerKg || fallbackUnitPrice;
                                        const subtotal = Number(item.subtotal) || quantity * price;
                                        return (
                                        <div className="farmer-order-detail-item" key={item.itemId || index}>
                                            <div>
                                                <strong>{item.productName ? translateCropName(item.productName, lang) : (fallbackItem?.crop ? translateCropName(fallbackItem.crop, lang) : null) || t('fresh_produce') || 'Fresh produce'}</strong>
                                                <span>{formatNumber(quantity)} {translateUnit(item.unit || 'kg', t)}</span>
                                            </div>
                                            <div>
                                                <span>{(item.unit || 'kg') === 'kg' ? t('price_per_kg') : `${t('price_per_selected_unit')} / ${translateUnit(item.unit, t)}`}</span>
                                                <strong>₹{price.toLocaleString(dateLocale)}</strong>
                                            </div>
                                            <div>
                                                <span>{t('total')}</span>
                                                <strong>₹{subtotal.toLocaleString(dateLocale)}</strong>
                                            </div>
                                        </div>
                                        );
                                    })}
                                </div>
                            </>
                        )}
                    </section>
                </div>
            )}
        </div>
    );
}
