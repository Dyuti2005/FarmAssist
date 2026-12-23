import React, { useState, useEffect } from 'react';
import { ArrowLeft, Trash2, ShoppingCart, Plus, Minus, Package, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { getProductImage } from '../../utils/imageMapper';
import { sanitizeProduct } from '../../utils/dataCleaner';
import { useLanguage } from '../../context/LanguageContext';
import { API_BASE_URL } from '../../services/apiConfig.js';
import { translateUnit } from '../../utils/i18nHelpers';
import { translateCropName, translatePersonName } from '../../utils/textTranslator.js';

export default function BuyerCart() {
    const { t, lang, formatCurrency, formatNumber } = useLanguage();
    const navigate = useNavigate();
    const [cartItems, setCartItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [placingOrder, setPlacingOrder] = useState(false);
    const [summaryOpen, setSummaryOpen] = useState(false);
    const [checkoutOrderId, setCheckoutOrderId] = useState(null);
    const [checkoutError, setCheckoutError] = useState(null);
    const [busyItems, setBusyItems] = useState(new Set());

    const token = localStorage.getItem('fc_token');

    const fetchCart = async () => {
        setError(null);
        try {
            setLoading(true);
            const res = await fetch(`${API_BASE_URL}/api/cart`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (res.ok && data.success && Array.isArray(data.cart)) {
                // Sanitize the nested product in each cart item
                const sanitizedCart = data.cart.map(item => {
                    if (item.product) {
                        return { ...item, product: sanitizeProduct(item.product) };
                    }
                    return item;
                });
                setCartItems(sanitizedCart);
            } else {
                throw new Error(data.message || t('failed_load_cart'));
            }
        } catch (e) {
            setError(e.message || t('network_cart_error'));
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchCart();
    }, []);

    const updateQuantity = async (id, currentQty, amount) => {
        const newQty = currentQty + amount;
        if (newQty <= 0) return;

        setBusyItems((current) => new Set(current).add(id));
        setError(null);
        try {
            const res = await fetch(`${API_BASE_URL}/api/cart/${id}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ quantity: newQty })
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || t('failed_update_quantity'));
            await fetchCart();
        } catch (e) {
            console.error(e);
            setError(e.message || t('error_update_quantity'));
        } finally {
            setBusyItems((current) => {
                const next = new Set(current);
                next.delete(id);
                return next;
            });
        }
    };

    const removeItem = async (id) => {
        setBusyItems((current) => new Set(current).add(id));
        setError(null);
        try {
            const res = await fetch(`${API_BASE_URL}/api/cart/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || t('failed_remove_cart_item'));
            setCartItems((items) => items.filter(item => item.id !== id));
        } catch (e) {
            console.error("Failed to delete", e);
            setError(e.message || t('failed_remove_cart_item'));
        } finally {
            setBusyItems((current) => {
                const next = new Set(current);
                next.delete(id);
                return next;
            });
        }
    };

    const placeOrder = async () => {
        if (cartItems.length === 0) return;
        setCheckoutError(null);
        setSummaryOpen(true);
    };

    const continueToPayment = async () => {
        setPlacingOrder(true);
        setCheckoutError(null);
        try {
            let orderId = checkoutOrderId;
            if (!orderId) {
                const orderRes = await fetch(`${API_BASE_URL}/api/orders`, {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const orderData = await orderRes.json();
                if (!orderRes.ok || !orderData.success || !orderData.order?.id) {
                    throw new Error(orderData.message || t('failed_place_order'));
                }
                orderId = orderData.order.id;
                setCheckoutOrderId(orderId);
            }

            const paymentRes = await fetch(`${API_BASE_URL}/api/payments/order/${orderId}/create`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const paymentData = await paymentRes.json();
            if (!paymentRes.ok || !paymentData.success) {
                throw new Error(paymentData.message || t('payment_init_failed'));
            }

            setSummaryOpen(false);
            navigate(`/buyer/orders/${orderId}`, { state: { openCheckout: true } });
        } catch (checkoutFailure) {
            setCheckoutError(checkoutFailure.message || t('network_place_order_error'));
        } finally {
            setPlacingOrder(false);
        }
    };

    const subtotal = cartItems.reduce((acc, item) => {
        const price = item.product?.price ?? item.priceAtAdd;
        return acc + (item.quantity * price);
    }, 0);

    return (
        <div style={{ paddingBottom: '40px' }}>
            <Link to="/buyer/marketplace" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: 'var(--color-green-dark)', textDecoration: 'none', marginBottom: '24px', fontWeight: 600 }}>
                <ArrowLeft size={20} /> {t('continue_shopping') || 'Continue Shopping'}
            </Link>

            <div style={{ marginBottom: '32px' }}>
                <h1 style={{ color: 'var(--color-green-deep)', fontSize: '2.5rem', fontWeight: 900, marginBottom: '8px', letterSpacing: '-0.02em', display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <ShoppingCart size={36} color="var(--color-green-primary)" /> {t('my_cart') || 'My Cart'}
                </h1>
                <p style={{ color: 'var(--color-green-dark)', fontSize: '1.1rem', fontWeight: 500 }}>{t('cart_desc') || 'Review your selected produce before organizing contracts.'}</p>
                {summaryOpen && (
                    <div
                        role="presentation"
                        onMouseDown={(event) => {
                            if (event.target === event.currentTarget && !placingOrder) setSummaryOpen(false);
                        }}
                        style={{
                            position: 'fixed',
                            inset: 0,
                            zIndex: 1000,
                            backgroundColor: 'rgba(0, 0, 0, 0.45)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: '20px'
                        }}
                    >
                        <section
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="checkout-summary-title"
                            style={{
                                width: 'min(560px, 100%)',
                                maxHeight: '85vh',
                                overflowY: 'auto',
                                backgroundColor: 'white',
                                padding: '28px',
                                borderRadius: '20px',
                                boxShadow: '0 12px 40px rgba(0,0,0,0.2)'
                            }}
                        >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
                                <h2 id="checkout-summary-title" style={{ margin: 0, color: 'var(--color-green-deep)', fontWeight: 900 }}>
                                    {t('order_summary') || 'Order Summary'}
                                </h2>
                                <button
                                    type="button"
                                    disabled={placingOrder}
                                    onClick={() => setSummaryOpen(false)}
                                    aria-label={t('close') || 'Close'}
                                    style={{ border: 0, background: 'transparent', color: 'var(--color-green-deep)', cursor: 'pointer' }}
                                >
                                    <X size={22} />
                                </button>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '20px' }}>
                                {cartItems.map((item) => {
                                    const price = item.product?.price ?? item.priceAtAdd;
                                    return (
                                        <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '16px', color: 'var(--color-green-dark)' }}>
                                            <span>{translateCropName(item.product?.productName || item.product?.title, lang)} — {formatNumber(item.quantity)} {translateUnit(item.product?.unit, t)}</span>
                                            <strong style={{ color: 'var(--color-green-deep)', whiteSpace: 'nowrap' }}>
                                                {formatCurrency(item.quantity * price, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </strong>
                                        </div>
                                    );
                                })}
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--color-green-very-light)', paddingTop: '16px', marginBottom: '20px', fontWeight: 900, color: 'var(--color-green-deep)', fontSize: '1.2rem' }}>
                                <span>{t('total_payable') || 'Total Payable'}</span>
                                <span>{formatCurrency(subtotal, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                            </div>

                            {checkoutError && (
                                <div role="alert" style={{ backgroundColor: '#FFEBEE', color: '#D32F2F', padding: '12px 16px', borderRadius: '12px', marginBottom: '16px', fontWeight: 600 }}>
                                    {checkoutError}
                                </div>
                            )}

                            <p style={{ color: 'var(--color-green-dark)', margin: '0 0 18px', lineHeight: 1.5 }}>
                                {t('payment_step_description') || 'Your order will remain pending until Razorpay confirms your payment.'}
                            </p>
                            <button
                                type="button"
                                onClick={continueToPayment}
                                disabled={placingOrder || cartItems.length === 0}
                                style={{
                                    width: '100%',
                                    padding: '14px',
                                    backgroundColor: 'var(--color-green-primary)',
                                    color: 'white',
                                    borderRadius: '12px',
                                    border: 'none',
                                    fontWeight: 800,
                                    cursor: placingOrder ? 'wait' : 'pointer',
                                    opacity: placingOrder ? 0.7 : 1
                                }}
                            >
                                {placingOrder
                                    ? (t('preparing_payment') || 'Preparing secure payment...')
                                    : (t('continue_to_payment') || 'Continue to Payment')}
                            </button>
                        </section>
                    </div>
                )}
            </div>

            {error ? (
                <div role="alert" style={{ backgroundColor: '#FFEBEE', color: '#D32F2F', padding: '24px', borderRadius: '16px', fontWeight: 700 }}>
                    {error}
                    <button type="button" onClick={fetchCart} style={{ display: 'block', marginTop: 12, color: 'var(--color-green-deep)', fontWeight: 700 }}>{t('retry') || 'Try again'}</button>
                </div>
            ) : loading ? (
                <div style={{ color: 'var(--color-green-deep)', fontWeight: 600 }}>{t('loading_cart') || 'Loading cart items...'}</div>
            ) : cartItems.length === 0 ? (
                <div style={{ backgroundColor: 'white', padding: '64px 32px', borderRadius: '24px', textAlign: 'center', border: '1px dashed var(--color-green-medium)' }}>
                    <Package size={48} color="var(--color-green-light)" style={{ marginBottom: '16px' }} />
                    <h3 style={{ color: 'var(--color-green-deep)', fontSize: '1.25rem', marginBottom: '8px' }}>{t('cart_empty') || 'Your cart is empty'}</h3>
                    <p style={{ color: 'var(--color-green-dark)', marginBottom: '24px' }}>{t('cart_empty_desc') || 'Browse the marketplace to find high-quality verified produce.'}</p>
                    <Link to="/buyer/marketplace" style={{ padding: '12px 32px', display: 'inline-block', backgroundColor: 'var(--color-green-primary)', color: 'white', borderRadius: '12px', textDecoration: 'none', fontWeight: 700 }}>
                        {t('explore_marketplace') || 'Explore Marketplace'}
                    </Link>
                </div>
            ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(350px, 2fr) 1fr', gap: '32px' }}>
                    {/* Cart Items List */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                        {cartItems.map((item) => (
                            <div key={item.id} style={{ backgroundColor: 'var(--color-white)', padding: '24px', borderRadius: '20px', boxShadow: '0 4px 16px rgba(0,0,0,0.03)', border: '1px solid var(--color-green-very-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
                                    <div style={{ width: '80px', height: '80px', borderRadius: '12px', overflow: 'hidden', flexShrink: 0 }}>
                                        <img src={getProductImage(item.product?.productName || item.product?.title)} alt={item.product?.productName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                    </div>
                                    <div>
                                        <h3 style={{ margin: '0 0 8px 0', color: 'var(--color-green-deep)', fontSize: '1.2rem', fontWeight: 800 }}>{translateCropName(item.product?.productName || item.product?.title, lang)}</h3>
                                        <div style={{ color: 'var(--color-green-dark)', fontSize: '0.9rem', marginBottom: '4px' }}>{t('listed_by') || 'Listed by'}: {translatePersonName(item.product?.farmer, lang)}</div>
                                        <div style={{ color: 'var(--color-green-primary)', fontWeight: 700 }}>{formatCurrency(item.priceAtAdd)} / {translateUnit(item.product?.unit, t)}</div>

                                        {item.product?.status !== 'AVAILABLE' && (
                                            <div style={{ color: '#D32F2F', fontSize: '0.85rem', fontWeight: 700, marginTop: '8px' }}>{t('currently_unavailable') || 'Currently Unavailable'}</div>
                                        )}
                                        {item.product?.status === 'AVAILABLE' && item.quantity > item.product?.quantity && (
                                            <div style={{ color: '#E65100', fontSize: '0.85rem', fontWeight: 700, marginTop: '8px' }}>{t('only_left')?.replace('{qty}', formatNumber(item.product?.quantity))?.replace('{unit}', translateUnit(item.product?.unit, t)) || `Only ${formatNumber(item.product?.quantity)} ${item.product?.unit} left`}</div>
                                        )}
                                    </div>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', backgroundColor: 'var(--color-bg-lightest)', borderRadius: '12px', border: '1px solid var(--color-green-very-light)' }}>
                                        <button disabled={busyItems.has(item.id) || item.product?.status !== 'AVAILABLE'} onClick={() => updateQuantity(item.id, item.quantity, -1)} style={{ padding: '8px', border: 'none', backgroundColor: 'transparent', cursor: item.product?.status !== 'AVAILABLE' ? 'not-allowed' : 'pointer', color: 'var(--color-green-deep)', opacity: item.product?.status !== 'AVAILABLE' ? 0.4 : 1 }} aria-label={t('decrease_quantity')}><Minus size={16} /></button>
                                        <div style={{ padding: '0 12px', fontWeight: 800, color: 'var(--color-green-deep)', opacity: item.product?.status !== 'AVAILABLE' ? 0.4 : 1 }}>{formatNumber(item.quantity)} {translateUnit(item.product?.unit, t)}</div>
                                        <button disabled={busyItems.has(item.id) || item.product?.status !== 'AVAILABLE' || item.quantity >= item.product?.quantity} onClick={() => updateQuantity(item.id, item.quantity, 1)} style={{ padding: '8px', border: 'none', backgroundColor: 'transparent', cursor: (item.product?.status !== 'AVAILABLE' || item.quantity >= item.product?.quantity) ? 'not-allowed' : 'pointer', color: 'var(--color-green-deep)', opacity: (item.product?.status !== 'AVAILABLE' || item.quantity >= item.product?.quantity) ? 0.4 : 1 }} aria-label={t('increase_quantity')}><Plus size={16} /></button>
                                    </div>
                                    <div style={{ fontSize: '1.2rem', fontWeight: 900, color: 'var(--color-green-deep)', minWidth: '100px', textAlign: 'right' }}>
                                        {formatCurrency(item.subtotal)}
                                    </div>
                                    <button disabled={busyItems.has(item.id)} onClick={() => removeItem(item.id)} style={{ padding: '8px', backgroundColor: '#FFEBEE', color: '#D32F2F', border: 'none', borderRadius: '10px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: busyItems.has(item.id) ? 0.5 : 1 }} title={t('remove_item')} aria-label={t('remove_item')}>
                                        <Trash2 size={18} />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Cart Totals Summary */}
                    <div style={{ alignSelf: 'start', backgroundColor: 'var(--color-white)', padding: '32px', borderRadius: '24px', boxShadow: '0 4px 16px rgba(0,0,0,0.03)', border: '1px solid var(--color-green-very-light)', position: 'sticky', top: '24px' }}>
                        <h3 style={{ color: 'var(--color-green-deep)', fontSize: '1.25rem', fontWeight: 800, margin: '0 0 24px 0' }}>{t('order_summary') || 'Order Summary'}</h3>

                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px', color: 'var(--color-green-dark)', fontWeight: 600 }}>
                            <span>{t('subtotal') || 'Subtotal'} ({formatNumber(cartItems.length)} {t('items') || 'items'})</span>
                            <span>{formatCurrency(subtotal)}</span>
                        </div>

                        <div style={{ borderTop: '1px solid var(--color-green-very-light)', margin: '24px 0' }}></div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '32px', color: 'var(--color-green-deep)', fontWeight: 900, fontSize: '1.4rem' }}>
                            <span>{t('total_estimate') || 'Total Estimate'}</span>
                            <span>{formatCurrency(subtotal)}</span>
                        </div>

                        <button
                            disabled={placingOrder || cartItems.some(i => i.product?.status !== 'AVAILABLE' || i.quantity > i.product?.quantity)}
                            onClick={placeOrder}
                            style={{ width: '100%', padding: '16px', backgroundColor: 'var(--color-green-primary)', color: 'white', borderRadius: '12px', border: 'none', fontWeight: 800, fontSize: '1.1rem', cursor: placingOrder || cartItems.some(i => i.product?.status !== 'AVAILABLE' || i.quantity > i.product?.quantity) ? 'not-allowed' : 'pointer' }}>
                            {placingOrder ? (t('processing') || 'Processing...') : (t('place_order') || 'Place Order')}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
