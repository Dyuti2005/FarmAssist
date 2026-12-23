import React, { useState, useEffect, useRef } from 'react';
import { ArrowLeft, Package, Clock, Calendar, CheckCircle } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { getProductImage } from '../../utils/imageMapper';
import { cleanString } from '../../utils/dataCleaner';
import { API_BASE_URL } from '../../services/apiConfig.js';
import { useLanguage } from '../../context/LanguageContext';
import { translateStatus, translateUnit } from '../../utils/i18nHelpers';
import { translateCropName } from '../../utils/textTranslator.js';

const fulfilledOrderStatuses = new Set(['COMPLETED', 'DELIVERED', 'FULFILLED']);

const isFulfilledOrder = (order) => {
    if (fulfilledOrderStatuses.has(String(order?.status || '').toUpperCase())) return true;
    return Array.isArray(order?.items) &&
        order.items.length > 0 &&
        order.items.every((item) => fulfilledOrderStatuses.has(String(item.status || '').toUpperCase()));
};

export default function BuyerOrderDetails() {
    const { t, lang, formatCurrency, formatNumber, formatDateTime } = useLanguage();
    const { id } = useParams();
    const location = useLocation();
    const navigate = useNavigate();
    const autoCheckoutOrderId = useRef(null);
    const [order, setOrder] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const [payment, setPayment] = useState(null);
    const [fetchingPayment, setFetchingPayment] = useState(false);
    const [paymentMessage, setPaymentMessage] = useState('');
    const [paymentMessageType, setPaymentMessageType] = useState('info');
    const [isPaymentLoading, setIsPaymentLoading] = useState(false);
    const [qrAttemptStatus, setQrAttemptStatus] = useState('');
    const [blockchainData, setBlockchainData] = useState(null);

    const showPaymentMessage = (message, type = 'error') => {
        setPaymentMessage(message);
        setPaymentMessageType(type);
    };

    useEffect(() => {
        const fetchOrder = async () => {
            try {
                const token = localStorage.getItem('fc_token');
                const res = await fetch(`${API_BASE_URL}/api/orders/${id}`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const data = await res.json();
                if (data.success) {
                    setOrder(data.order);

                    // Fetch payment status
                    setFetchingPayment(true);
                    let paymentData = null;
                    try {
                        const pRes = await fetch(`${API_BASE_URL}/api/payments/order/${id}`, {
                            headers: { 'Authorization': `Bearer ${token}` }
                        });
                        const pData = await pRes.json();
                        if (pData.success) {
                            setPayment(pData.payment);
                            paymentData = pData.payment;
                            if (pData.payment?.status === 'PAID' && data.order.status === 'PENDING') {
                                showPaymentMessage(t('payment_paid_stock_pending'), 'error');
                            }
                        }
                    } finally {
                        setFetchingPayment(false);
                    }

                    if (location.state?.openCheckout && autoCheckoutOrderId.current !== id) {
                        autoCheckoutOrderId.current = id;
                        navigate(location.pathname, { replace: true, state: null });
                        if (
                            data.order.status === 'PENDING' &&
                            paymentData?.status !== 'PAID' &&
                            paymentData?.displayStatus !== 'COMPLETED'
                        ) {
                            await openCheckout();
                        }
                    }

                    // Fetch blockchain status
                    const bRes = await fetch(`${API_BASE_URL}/api/orders/${id}/blockchain-verification`, {
                        headers: { 'Authorization': `Bearer ${token}` }
                    });
                    const bData = await bRes.json();
                    if (bData.success && bData.verification.status) {
                        setBlockchainData(bData.verification);
                    }

                } else {
                    setError(t('order_not_found'));
                }
            } catch (e) {
                setError(t('network_order_error'));
            } finally {
                setLoading(false);
            }
        };
        fetchOrder();
    }, [id]);

    useEffect(() => {
        if (
            !payment ||
            payment.status !== 'PENDING' ||
            payment.displayStatus === 'COMPLETED' ||
            payment.qrCodeStatus !== 'ACTIVE'
        ) return undefined;

        let isMounted = true;
        let isChecking = false;
        const checkQrStatus = async () => {
            if (isChecking) return;
            isChecking = true;
            try {
                const token = localStorage.getItem('fc_token');
                const res = await fetch(`${API_BASE_URL}/api/payments/order/${id}/qr-status`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                const data = await res.json();
                if (!res.ok || !data.success || !isMounted) return;

                setPayment(data.payment);
                setQrAttemptStatus(data.attemptStatus || '');
                if (data.payment?.status === 'PAID') {
                    setOrder((current) => current ? { ...current, status: data.orderStatus || 'CONFIRMED' } : current);
                    showPaymentMessage(
                        data.fulfillmentIssue ? t('payment_paid_stock_pending') : t('payment_verified_success'),
                        data.fulfillmentIssue ? 'error' : 'success'
                    );
                } else if (data.attemptStatus === 'FAILED') {
                    showPaymentMessage(t('qr_payment_failed'), 'error');
                } else if (data.attemptStatus === 'EXPIRED') {
                    showPaymentMessage(t('qr_code_expired'), 'info');
                }
            } catch (pollError) {
                console.error('Could not check QR payment status:', pollError);
            } finally {
                isChecking = false;
            }
        };

        checkQrStatus();
        const interval = window.setInterval(checkQrStatus, 5000);
        return () => {
            isMounted = false;
            window.clearInterval(interval);
        };
    }, [id, payment?.id, payment?.status, payment?.qrCodeStatus, t]);

    const verifyOnBlockchain = async () => {
        try {
            const token = localStorage.getItem('fc_token');
            const res = await fetch(`${API_BASE_URL}/api/orders/${id}/blockchain-verify`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (data.success) {
                setBlockchainData(data.verification);
                alert(t('order_verified_polygon'));
            } else {
                alert(t('verify_blockchain_failed'));
            }
        } catch (e) {
            alert(t('verify_blockchain_error'));
        }
    };

    const releaseCheckout = async () => {
        const token = localStorage.getItem('fc_token');
        const res = await fetch(`${API_BASE_URL}/api/payments/order/${id}/checkout/cancel`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
            throw new Error(data.message || t('payment_status_update_failed'));
        }
        if (data.payment) setPayment(data.payment);
        if (data.alreadyPaid || data.payment?.status === 'PAID') {
            setOrder((current) => current ? { ...current, status: data.orderStatus || 'CONFIRMED' } : current);
            showPaymentMessage(
                data.fulfillmentIssue ? t('payment_paid_stock_pending') : t('payment_verified_success'),
                data.fulfillmentIssue ? 'error' : 'success'
            );
        }
        return data;
    };

    const openRazorpay = (paymentData, key_id) => {
        if (typeof window.Razorpay !== 'function') {
            throw new Error(t('payment_sdk_unavailable'));
        }

        const token = localStorage.getItem('fc_token');
        let paymentHandled = false;
        const options = {
            key: key_id,
            amount: Math.round(paymentData.amount * 100),
            currency: "INR",
            name: "FarmChain Assist",
            description: `${t('order_payment_description') || 'Order Payment'} ${id}`,
            order_id: paymentData.razorpayOrderId,
            handler: async function (response) {
                paymentHandled = true;
                try {
                    const verifyRes = await fetch(`${API_BASE_URL}/api/payments/verify`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${token}`
                        },
                        body: JSON.stringify({
                            orderId: id,
                            razorpay_payment_id: response.razorpay_payment_id,
                            razorpay_order_id: response.razorpay_order_id,
                            razorpay_signature: response.razorpay_signature
                        })
                    });

                    const verifyData = await verifyRes.json();
                    if (!verifyRes.ok || !verifyData.success) {
                        throw new Error(verifyData.message || t('payment_verification_failed'));
                    }

                    setPayment(verifyData.payment);
                    setOrder((current) => current ? { ...current, status: verifyData.orderStatus || 'CONFIRMED' } : current);
                    showPaymentMessage(
                        verifyData.fulfillmentIssue ? t('payment_paid_stock_pending') : t('payment_verified_success'),
                        verifyData.fulfillmentIssue ? 'error' : 'success'
                    );
                } catch (error) {
                    showPaymentMessage(error.message || t('payment_verification_error'));
                }
            },
            modal: {
                ondismiss: () => {
                    if (!paymentHandled) {
                        showPaymentMessage(t('payment_cancelled_message'), 'info');
                        releaseCheckout().catch((error) => showPaymentMessage(error.message || t('payment_init_error')));
                    }
                }
            },
            prefill: {
                name: t('farmchain_buyer') || "FarmChain Buyer",
                email: "buyer@farmchain.com",
                contact: "9999999999"
            },
            theme: { color: "#168A4A" }
        };

        const rzp1 = new window.Razorpay(options);
        rzp1.on('payment.failed', function (response) {
            paymentHandled = true;
            const description = response?.error?.description;
            showPaymentMessage(`${t('payment_failed')}${description ? `: ${description}` : ''}`);
            releaseCheckout().catch((error) => showPaymentMessage(error.message || t('payment_init_error')));
        });
        rzp1.open();
    };

    const initPayment = async () => {
        setIsPaymentLoading(true);
        setPaymentMessage('');
        try {
            if (payment?.activePaymentMethod === 'CHECKOUT') {
                const released = await releaseCheckout();
                if (released.alreadyPaid || released.payment?.status === 'PAID') return;
            }
            const token = localStorage.getItem('fc_token');
            const res = await fetch(`${API_BASE_URL}/api/payments/order/${id}/create`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.message || t('payment_init_failed'));
            }
            if (!data.payment) {
                throw new Error(t('payment_init_failed'));
            }
            setPayment(data.payment);
            setQrAttemptStatus('');
            if (data.qrCodeError) {
                showPaymentMessage(t('qr_unavailable_checkout'), 'info');
            }
        } catch (error) {
            showPaymentMessage(error.message || t('payment_init_error'));
        } finally {
            setIsPaymentLoading(false);
        }
    };

    const openCheckout = async () => {
        setIsPaymentLoading(true);
        setPaymentMessage('');
        let checkoutPrepared = false;
        try {
            const token = localStorage.getItem('fc_token');
            const res = await fetch(`${API_BASE_URL}/api/payments/order/${id}/checkout`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.message || t('payment_init_failed'));
            }
            checkoutPrepared = true;
            setPayment(data.payment);
            if (data.alreadyPaid || data.payment?.status === 'PAID') {
                setOrder((current) => current ? { ...current, status: data.orderStatus || 'CONFIRMED' } : current);
                showPaymentMessage(
                    data.fulfillmentIssue ? t('payment_paid_stock_pending') : t('payment_verified_success'),
                    data.fulfillmentIssue ? 'error' : 'success'
                );
                return;
            }
            if (!data.payment?.razorpayOrderId || !data.key_id) {
                throw new Error(t('payment_init_failed'));
            }
            openRazorpay(data.payment, data.key_id);
        } catch (error) {
            if (checkoutPrepared) {
                try {
                    await releaseCheckout();
                } catch (releaseError) {
                    console.error('Could not release the Checkout payment method:', releaseError);
                }
            }
            showPaymentMessage(error.message || t('payment_init_error'));
        } finally {
            setIsPaymentLoading(false);
        }
    };
    const getStatusStyle = (status) => {
        switch (status) {
            case 'PENDING': return { bg: '#FFF3E0', color: '#E65100' };
            case 'CONFIRMED': return { bg: '#E6F4E1', color: '#168A4A' };
            case 'PROCESSING': return { bg: '#E3F2FD', color: '#1565C0' };
            case 'DELIVERED':
            case 'COMPLETED': return { bg: '#F3E5F5', color: '#6A1B9A' };
            case 'CANCELLED':
            case 'REJECTED': return { bg: '#FFEBEE', color: '#D32F2F' };
            default: return { bg: '#E3F2FD', color: '#1565C0' };
        }
    };

    if (loading) return <div style={{ fontWeight: 600, color: 'var(--color-green-deep)' }}>{t('loading')}</div>;

    if (error || !order) return (
        <div style={{ padding: '24px' }}>
            <Link to="/orders" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: 'var(--color-green-dark)', textDecoration: 'none', marginBottom: '24px', fontWeight: 600 }}><ArrowLeft size={20} /> {t('back_to_orders')}</Link>
            <div style={{ backgroundColor: '#FFEBEE', color: '#D32F2F', padding: '24px', borderRadius: '16px', fontWeight: 700 }}>{error}</div>
        </div>
    );

    const sStyle = getStatusStyle(order.status);
    const orderIsFulfilled = isFulfilledOrder(order);
    const displayedPaymentStatus = payment?.displayStatus || payment?.status;

    return (
        <div style={{ paddingBottom: '40px', maxWidth: '800px', margin: '0 auto' }}>
            <Link to="/orders" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: 'var(--color-green-dark)', textDecoration: 'none', marginBottom: '24px', fontWeight: 600 }}>
                <ArrowLeft size={20} /> {t('back_to_orders')}
            </Link>

            <div style={{ backgroundColor: 'var(--color-white)', padding: '32px', borderRadius: '24px', boxShadow: '0 4px 16px rgba(0,0,0,0.03)', border: '1px solid var(--color-green-very-light)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid var(--color-green-very-light)', paddingBottom: '24px', marginBottom: '24px' }}>
                    <div>
                        <h1 style={{ color: 'var(--color-green-deep)', fontSize: '2rem', fontWeight: 900, marginBottom: '8px' }}>{t('order_details')}</h1>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', color: 'var(--color-green-dark)' }}>
                            <span style={{ fontWeight: 800 }}>{t('id_label') || 'ID'}: {order.id}</span>
                            <span style={{ display: 'flex', gap: '4px', alignItems: 'center' }}><Calendar size={16} /> {formatDateTime(order.createdAt)}</span>
                        </div>
                    </div>
                    <div style={{ backgroundColor: sStyle.bg, color: sStyle.color, padding: '8px 16px', borderRadius: '12px', fontWeight: 800, fontSize: '1rem', textTransform: 'uppercase' }}>
                        {translateStatus(order.status, t)}
                    </div>
                </div>

                <h3 style={{ color: 'var(--color-green-deep)', fontSize: '1.25rem', fontWeight: 800, marginBottom: '16px' }}>{t('items_ordered')}</h3>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '32px' }}>
                    {order.items?.map(item => (
                        <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px', backgroundColor: 'var(--color-bg-lightest)', borderRadius: '16px', border: '1px solid var(--color-green-very-light)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                                <div style={{ width: '60px', height: '60px', borderRadius: '8px', overflow: 'hidden', flexShrink: 0 }}>
                                    <img src={getProductImage(cleanString(item.productName))} alt={cleanString(item.productName)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                </div>
                                <div>
                                    <h4 style={{ margin: '0 0 4px 0', color: 'var(--color-green-deep)', fontSize: '1.1rem', fontWeight: 800 }}>{translateCropName(cleanString(item.productName), lang)}</h4>
                                    <div style={{ color: 'var(--color-green-dark)', fontSize: '0.9rem' }}>{t('variety')}: {item.variety === 'Standard' ? t('grade_standard') : translateCropName(item.variety, lang)}</div>
                                    <div style={{ color: 'var(--color-green-primary)', fontWeight: 700, marginTop: '8px' }}>{formatCurrency(item.priceAtOrder)} / {translateUnit(item.unit, t)}</div>
                                </div>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                                <div style={{ fontWeight: 800, color: 'var(--color-green-dark)', fontSize: '1.1rem', marginBottom: '8px' }}>{formatNumber(item.quantity)} {translateUnit(item.unit, t)}</div>
                                <div style={{ fontWeight: 900, color: 'var(--color-green-deep)', fontSize: '1.2rem' }}>{formatCurrency(item.subtotal)}</div>
                            </div>
                        </div>
                    ))}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--color-green-very-light)', paddingTop: '24px', marginBottom: '24px' }}>
                    <span style={{ color: 'var(--color-green-deep)', fontWeight: 800, fontSize: '1.4rem' }}>{t('total_amount')}</span>
                    <span style={{ color: 'var(--color-green-primary)', fontWeight: 900, fontSize: '1.8rem' }}>{formatCurrency(order.totalAmount)}</span>
                </div>

                <div style={{ backgroundColor: 'var(--color-bg-lightest)', padding: '24px', borderRadius: '16px', border: '1px solid var(--color-green-very-light)' }}>
                    <h3 style={{ margin: '0 0 16px 0', color: 'var(--color-green-deep)', fontSize: '1.2rem', fontWeight: 800 }}>{t('payment_status')}</h3>

                    {paymentMessage && (
                        <div
                            role={paymentMessageType === 'error' ? 'alert' : 'status'}
                            style={{
                                color: paymentMessageType === 'error' ? '#D32F2F' : 'var(--color-green-dark)',
                                backgroundColor: paymentMessageType === 'error' ? '#FFEBEE' : 'var(--color-green-very-light)',
                                padding: '12px 16px',
                                borderRadius: '12px',
                                fontWeight: 600,
                                marginBottom: '16px'
                            }}
                        >
                            {paymentMessage}
                        </div>
                    )}

                    {fetchingPayment ? (
                        <div style={{ color: 'var(--color-green-dark)' }}>{t('checking_payment_status')}</div>
                    ) : payment ? (
                        <div>
                            {payment.id && (
                                <div style={{ color: 'var(--color-green-dark)', fontWeight: 600 }}>{t('payment_id')}: {payment.id}</div>
                            )}
                            <div style={{ fontWeight: 800, fontSize: '1.1rem', marginTop: '4px', color: ['PAID', 'COMPLETED'].includes(displayedPaymentStatus) ? 'var(--color-green-primary)' : 'var(--color-green-deep)' }}>
                                {t('status_label')}: {['PAID', 'COMPLETED'].includes(displayedPaymentStatus)
                                    ? t('payment_completed')
                                    : displayedPaymentStatus === 'FAILED'
                                        ? t('payment_failed')
                                        : displayedPaymentStatus === 'CANCELLED'
                                            ? t('status_cancelled')
                                            : t(`status_${displayedPaymentStatus.toLowerCase()}`) || displayedPaymentStatus}
                            </div>
                            {payment.displayStatusSource === 'ORDER_FULFILLMENT' && (
                                <p style={{ margin: '8px 0 0', color: 'var(--color-green-dark)', fontSize: '0.9rem' }}>
                                    {t('payment_completed_from_fulfillment')}
                                </p>
                            )}
                            {['PENDING', 'FAILED', 'CANCELLED'].includes(displayedPaymentStatus) && (
                                <>
                                    {payment.qrCodeImageUrl && payment.qrCodeStatus === 'ACTIVE' ? (
                                        <div style={{ margin: '20px 0', padding: '20px', backgroundColor: 'white', borderRadius: '16px', border: '1px solid var(--color-green-very-light)', textAlign: 'center' }}>
                                            <h4 style={{ margin: '0 0 8px', color: 'var(--color-green-deep)' }}>{t('scan_qr_to_pay')}</h4>
                                            <p style={{ margin: '0 0 16px', color: 'var(--color-green-dark)' }}>{t('qr_linked_to_order')}</p>
                                            <img
                                                src={payment.qrCodeImageUrl}
                                                alt={t('razorpay_payment_qr')}
                                                referrerPolicy="no-referrer"
                                                style={{ width: '220px', height: '220px', maxWidth: '100%', objectFit: 'contain' }}
                                            />
                                            {payment.qrCodeExpiresAt && (
                                                <div style={{ marginTop: '12px', color: 'var(--color-green-dark)', fontSize: '0.9rem' }}>
                                                    {t('qr_expires_at')}: {formatDateTime(payment.qrCodeExpiresAt)}
                                                </div>
                                            )}
                                            {qrAttemptStatus === 'PENDING' && (
                                                <div role="status" style={{ marginTop: '12px', color: 'var(--color-green-dark)', fontWeight: 600 }}>
                                                    {t('waiting_for_qr_payment')}
                                                </div>
                                            )}
                                        </div>
                                    ) : orderIsFulfilled ? (
                                        <div style={{ color: 'var(--color-green-primary)', fontWeight: 800 }}>
                                            {t('status_label')}: {t('payment_completed')}
                                            <p style={{ margin: '8px 0 0', color: 'var(--color-green-dark)', fontSize: '0.9rem', fontWeight: 500 }}>
                                                {t('payment_completed_from_fulfillment')}
                                            </p>
                                        </div>
                                    ) : (
                                        <div style={{ margin: '16px 0', color: 'var(--color-green-dark)' }}>
                                            {payment.activePaymentMethod === 'CHECKOUT'
                                                ? t('checkout_active')
                                                : payment.qrCodeStatus === 'CLOSED'
                                                    ? t('qr_code_expired')
                                                    : t('qr_unavailable_checkout')}
                                        </div>
                                    )}

                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginTop: '16px' }}>
                                        {(!payment.qrCodeImageUrl || payment.qrCodeStatus !== 'ACTIVE') && (
                                            <button
                                                onClick={initPayment}
                                                disabled={isPaymentLoading}
                                                style={{ padding: '12px 20px', backgroundColor: 'var(--color-green-deep)', color: 'white', border: 'none', borderRadius: '12px', fontWeight: 800, cursor: isPaymentLoading ? 'wait' : 'pointer', opacity: isPaymentLoading ? 0.7 : 1 }}
                                            >
                                                {isPaymentLoading
                                                    ? t('payment_initializing')
                                                    : payment.activePaymentMethod === 'CHECKOUT'
                                                        ? t('switch_to_qr')
                                                        : t('pay_with_qr')}
                                            </button>
                                        )}
                                        {payment.razorpayOrderId && (
                                            <button
                                                onClick={openCheckout}
                                                disabled={isPaymentLoading}
                                                style={{ padding: '12px 20px', backgroundColor: 'var(--color-green-primary)', color: 'white', border: 'none', borderRadius: '12px', fontWeight: 800, cursor: isPaymentLoading ? 'wait' : 'pointer', opacity: isPaymentLoading ? 0.7 : 1 }}
                                            >
                                                {isPaymentLoading ? t('payment_initializing') : t('pay_with_checkout')}
                                            </button>
                                        )}
                                    </div>
                                    <p style={{ margin: '12px 0 0', color: 'var(--color-green-dark)', fontSize: '0.9rem' }}>
                                        {t('payment_methods_note')}
                                    </p>
                                </>
                            )}
                        </div>
                    ) : (
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div style={{ color: 'var(--color-green-dark)', fontWeight: 600 }}>{t('no_payment_initialized')}</div>
                            <button onClick={initPayment} disabled={isPaymentLoading} style={{ padding: '12px 24px', backgroundColor: 'var(--color-green-deep)', color: 'white', border: 'none', borderRadius: '12px', fontWeight: 800, cursor: isPaymentLoading ? 'wait' : 'pointer', opacity: isPaymentLoading ? 0.7 : 1 }}>
                                {isPaymentLoading ? t('payment_initializing') : t('pay_now')}
                            </button>
                        </div>
                    )}
                </div>

                {/* Blockchain Verification Box */}
                <div style={{ backgroundColor: 'white', padding: '32px', borderRadius: '24px', boxShadow: '0 4px 12px rgba(0,0,0,0.02)', marginTop: '24px' }}>
                    <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--color-green-deep)', marginBottom: '24px' }}>{t('polygon_verification')}</h2>

                    {blockchainData ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                            <div style={{ padding: '16px', backgroundColor: '#F3F4F6', borderRadius: '12px' }}>
                                <div style={{ fontSize: '0.875rem', color: '#6B7280', marginBottom: '4px' }}>{t('network')}</div>
                                <div style={{ fontWeight: 600, color: '#111827' }}>{blockchainData.network}</div>
                            </div>
                            <div style={{ padding: '16px', backgroundColor: '#F3F4F6', borderRadius: '12px' }}>
                                <div style={{ fontSize: '0.875rem', color: '#6B7280', marginBottom: '4px' }}>{t('transaction_hash')}</div>
                                <div style={{ fontWeight: 600, color: '#168A4A', wordBreak: 'break-all' }}>
                                    <a href={`https://amoy.polygonscan.com/tx/${blockchainData.transactionHash}`} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--color-green-primary)', textDecoration: 'none' }}>
                                        {blockchainData.transactionHash}
                                    </a>
                                </div>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#168A4A', fontWeight: 600 }}>
                                <CheckCircle size={20} /> {t('verified_polygon')}
                            </div>
                        </div>
                    ) : (
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div style={{ color: 'var(--color-green-dark)', fontWeight: 600 }}>{t('not_verified_polygon')}</div>
                            <button onClick={verifyOnBlockchain} style={{ padding: '12px 24px', backgroundColor: '#8247E5', color: 'white', border: 'none', borderRadius: '12px', fontWeight: 800, cursor: 'pointer' }}>
                                {t('verify_polygon')}
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
