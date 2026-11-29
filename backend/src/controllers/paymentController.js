const prisma = require('../config/db');
const Razorpay = require('razorpay');
const crypto = require('crypto');

const placeholderKeyIds = new Set(['rzp_test_farmchain2026', 'rzp_test_dummy']);

const getRazorpayConfig = () => {
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!/^rzp_test_[A-Za-z0-9]+$/.test(keyId || '') || placeholderKeyIds.has(keyId) ||
        !keySecret || keySecret === 'rzp_secret_dummy') {
        const error = new Error('Razorpay TEST credentials are missing or invalid. Configure a valid test Key ID and Key Secret.');
        error.code = 'RAZORPAY_TEST_CONFIGURATION';
        throw error;
    }
    return { keyId, keySecret };
};

const getRazorpayClient = () => {
    const { keyId, keySecret } = getRazorpayConfig();
    return new Razorpay({ key_id: keyId, key_secret: keySecret });
};

const isValidHexSignature = (expected, actual) => {
    if (typeof actual !== 'string' || !/^[a-f\d]{64}$/i.test(actual)) return false;
    const expectedBuffer = Buffer.from(expected, 'hex');
    const actualBuffer = Buffer.from(actual, 'hex');
    return expectedBuffer.length === actualBuffer.length && crypto.timingSafeEqual(expectedBuffer, actualBuffer);
};

const isCaptured = (payment) => payment?.status === 'captured' && payment.captured === true;
const isInFlight = (payment) => ['created', 'authorized'].includes(payment?.status);

const fulfilledOrderStatuses = new Set(['COMPLETED', 'DELIVERED', 'FULFILLED']);

const isFulfilledOrder = (order) => {
    if (fulfilledOrderStatuses.has(String(order?.status || '').toUpperCase())) return true;
    return Array.isArray(order?.items) &&
        order.items.length > 0 &&
        order.items.every((item) => fulfilledOrderStatuses.has(String(item.status || '').toUpperCase()));
};

const toPublicPayment = (payment, order = null) => {
    const completedByFulfillment = isFulfilledOrder(order) && payment.status !== 'PAID';
    return {
        id: payment.id,
        orderId: payment.orderId,
        amount: payment.amount,
        currency: payment.currency,
        status: payment.status,
        displayStatus: completedByFulfillment ? 'COMPLETED' : payment.status,
        displayStatusSource: completedByFulfillment ? 'ORDER_FULFILLMENT' : 'PAYMENT_RECORD',
        razorpayOrderId: payment.razorpayOrderId,
        qrCodeImageUrl: payment.razorpayQrImageUrl,
        qrCodeExpiresAt: payment.razorpayQrExpiresAt,
        qrCodeStatus: payment.razorpayQrStatus,
        activePaymentMethod: payment.activePaymentMethod
    };
};

const getProviderCollection = (collection) => Array.isArray(collection?.items) ? collection.items : [];

const findOrderPayment = async (orderId) => {
    const intent = await prisma.payment.findUnique({ where: { intentKey: orderId } });
    if (intent) return intent;

    const orderPayments = await prisma.payment.findMany({
        where: { orderId },
        orderBy: { createdAt: 'desc' }
    });
    const existing = orderPayments.find((payment) => payment.status === 'PAID') || orderPayments[0];
    if (!existing) return null;
    return existing;
};

const ensureOrderPayment = async (order) => {
    const existing = await findOrderPayment(order.id);
    if (existing) {
        if (existing.intentKey === order.id && !['FAILED', 'CANCELLED'].includes(existing.status)) return existing;
        try {
            return await prisma.payment.update({
                where: { id: existing.id },
                data: {
                    intentKey: order.id,
                    ...(['FAILED', 'CANCELLED'].includes(existing.status) ? { status: 'PENDING' } : {})
                }
            });
        } catch (error) {
            if (error.code !== 'P2002') throw error;
            return prisma.payment.findUnique({ where: { intentKey: order.id } });
        }
    }

    try {
        return await prisma.payment.create({
            data: {
                orderId: order.id,
                intentKey: order.id,
                amount: order.totalAmount,
                currency: 'INR',
                status: 'PENDING',
                provider: 'RAZORPAY'
            }
        });
    } catch (error) {
        if (error.code !== 'P2002') throw error;
        return prisma.payment.findUnique({ where: { intentKey: order.id } });
    }
};

const updatePaidOrder = async (payment, providerPayment, signature = null) => {
    try {
        return await prisma.$transaction(async (tx) => {
            const current = await tx.payment.findUnique({
                where: { id: payment.id },
                include: { order: { include: { items: true } } }
            });
            if (!current) throw new Error('PAYMENT_RECORD_NOT_FOUND');
            if (current.status === 'PAID') {
                if (current.transactionId !== providerPayment.id) throw new Error('DUPLICATE_CAPTURE');
                return { payment: current, orderStatus: current.order.status, fulfillmentIssue: false };
            }

            let fulfillmentIssue = false;
            const order = current.order;
            if (order.status === 'PENDING') {
                const products = [];
                for (const item of order.items) {
                    if (!item.productId) continue;
                    const product = await tx.product.findUnique({ where: { id: item.productId } });
                    if (!product || product.status !== 'AVAILABLE' || product.quantity < item.quantity) {
                        fulfillmentIssue = true;
                        break;
                    }
                    products.push({ item, product });
                }

                if (!fulfillmentIssue) {
                    for (const { item } of products) {
                        const updated = await tx.product.updateMany({
                            where: {
                                id: item.productId,
                                quantity: { gte: item.quantity },
                                status: 'AVAILABLE'
                            },
                            data: { quantity: { decrement: item.quantity } }
                        });
                        if (updated.count !== 1) throw new Error('STOCK_CHANGED');

                        const product = await tx.product.findUnique({ where: { id: item.productId } });
                        if (product.quantity === 0) {
                            await tx.product.update({
                                where: { id: item.productId },
                                data: { status: 'UNAVAILABLE' }
                            });
                        }
                    }

                    await tx.orderItem.updateMany({
                        where: { orderId: order.id, status: 'PENDING' },
                        data: { status: 'CONFIRMED' }
                    });
                    await tx.order.update({
                        where: { id: order.id },
                        data: { status: 'CONFIRMED' }
                    });

                    for (const item of order.items) {
                        if (!item.productId) continue;
                        await tx.cartItem.deleteMany({
                            where: {
                                buyerId: order.buyerId,
                                productId: item.productId,
                                quantity: item.quantity
                            }
                        });
                    }
                }
            }

            const updatedPayment = await tx.payment.update({
                where: { id: current.id },
                data: {
                    status: 'PAID',
                    transactionId: providerPayment.id,
                    razorpaySignature: signature,
                    razorpayQrStatus: payment.razorpayQrCodeId ? 'CLOSED' : current.razorpayQrStatus,
                    activePaymentMethod: 'NONE'
                }
            });
            return {
                payment: updatedPayment,
                orderStatus: fulfillmentIssue ? order.status : (order.status === 'PENDING' ? 'CONFIRMED' : order.status),
                fulfillmentIssue
            };
        }, { isolationLevel: 'Serializable', maxWait: 5000, timeout: 20000 });
    } catch (error) {
        if (error.message !== 'STOCK_CHANGED' && error.code !== 'P2034') throw error;

        console.error('Verified payment could not reserve stock for order:', payment.orderId);
        const updatedPayment = await prisma.payment.update({
            where: { id: payment.id },
            data: {
                status: 'PAID',
                transactionId: providerPayment.id,
                razorpaySignature: signature,
                razorpayQrStatus: payment.razorpayQrCodeId ? 'CLOSED' : payment.razorpayQrStatus,
                activePaymentMethod: 'NONE'
            }
        });
        return { payment: updatedPayment, orderStatus: 'PENDING', fulfillmentIssue: true };
    }
};

const validateProviderPayment = (providerPayment, payment, expectedOrderId = null) => {
    if (!providerPayment ||
        providerPayment.amount !== Math.round(payment.amount * 100) ||
        providerPayment.currency !== payment.currency ||
        (expectedOrderId && providerPayment.order_id !== expectedOrderId)) {
        return false;
    }
    return isCaptured(providerPayment);
};

const settleCapturedPayment = async (payment, providerPayment, signature = null, expectedOrderId = payment.razorpayOrderId) => {
    if (!validateProviderPayment(providerPayment, payment, expectedOrderId)) {
        const error = new Error('Razorpay payment is not captured or does not match the order amount.');
        error.code = 'PAYMENT_NOT_CAPTURED';
        throw error;
    }
    return updatePaidOrder(payment, providerPayment, signature);
};

const respondWithConfigurationError = (res, error, label) => {
    if (error.code === 'PAYMENT_NOT_CAPTURED') {
        return res.status(409).json({ success: false, message: error.message });
    }
    if (error.message === 'DUPLICATE_CAPTURE') {
        return res.status(409).json({ success: false, message: 'This order already has a verified payment.' });
    }
    const configurationError = error.code === 'RAZORPAY_TEST_CONFIGURATION';
    console.error(label, configurationError ? 'Razorpay TEST credentials are missing or invalid.' : error.code || error.message);
    return res.status(configurationError ? 503 : 500).json({
        success: false,
        message: configurationError
            ? error.message
            : 'Unable to process the payment request. Please try again.'
    });
};

// GET /api/payments/order/:orderId
exports.getPaymentStatus = async (req, res) => {
    try {
        const { orderId } = req.params;
        const order = await prisma.order.findFirst({
            where: { id: orderId, buyerId: req.user.userId },
            include: { items: { select: { status: true } } }
        });
        if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });

        const payment = await findOrderPayment(orderId);
        const publicPayment = payment
            ? toPublicPayment(payment, order)
            : isFulfilledOrder(order)
                ? {
                    id: null,
                    orderId: order.id,
                    amount: order.totalAmount,
                    currency: 'INR',
                    status: 'COMPLETED',
                    displayStatus: 'COMPLETED',
                    displayStatusSource: 'ORDER_FULFILLMENT',
                    razorpayOrderId: null,
                    qrCodeImageUrl: null,
                    qrCodeExpiresAt: null,
                    qrCodeStatus: null,
                    activePaymentMethod: null
                }
                : null;
        res.json({
            success: true,
            payment: publicPayment,
            orderStatus: order.status
        });
    } catch (error) {
        return respondWithConfigurationError(res, error, 'Fetch payment status error:');
    }
};

// POST /api/payments/order/:orderId/create
exports.createPayment = async (req, res) => {
    try {
        const { orderId } = req.params;
        const { keyId } = getRazorpayConfig();
        const order = await prisma.order.findFirst({
            where: { id: orderId, buyerId: req.user.userId },
            include: { items: { select: { status: true } } }
        });
        if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });
        if (['CANCELLED', 'REJECTED'].includes(order.status)) {
            return res.status(409).json({ success: false, message: 'This order is no longer available for payment.' });
        }

        const existingPayment = await findOrderPayment(order.id);
        if (existingPayment?.status === 'PAID') {
            return res.json({ success: true, payment: toPublicPayment(existingPayment), key_id: keyId });
        }
        if (order.status !== 'PENDING' || isFulfilledOrder(order)) {
            return res.status(409).json({
                success: false,
                message: 'This order is already in fulfillment and cannot accept a new payment.'
            });
        }

        const amountInPaise = Math.round(order.totalAmount * 100);
        if (!Number.isSafeInteger(amountInPaise) || amountInPaise <= 0) {
            return res.status(400).json({ success: false, message: 'Order amount must be greater than zero.' });
        }

        let payment = await ensureOrderPayment(order);
        if (payment.status === 'PAID') {
            return res.json({ success: true, payment: toPublicPayment(payment), key_id: keyId });
        }

        if (payment.razorpayOrderId?.startsWith('order_dummy_rzp_')) {
            payment = await prisma.payment.update({
                where: { id: payment.id },
                data: {
                    razorpayOrderId: null,
                    razorpayQrCodeId: null,
                    razorpayQrImageUrl: null,
                    razorpayQrExpiresAt: null,
                    razorpayQrStatus: null,
                    activePaymentMethod: null
                }
            });
        }

        if (payment.activePaymentMethod === 'CHECKOUT') {
            return res.status(409).json({
                success: false,
                message: 'Razorpay Checkout is active. Finish or cancel it before switching payment methods.'
            });
        }

        const client = getRazorpayClient();
        if (!payment.razorpayOrderId) {
            let razorpayOrder;
            try {
                razorpayOrder = await client.orders.create({
                    amount: amountInPaise,
                    currency: 'INR',
                    receipt: `fc_${order.id}`
                });
            } catch (error) {
                console.error('Razorpay TEST order creation failed:', error.statusCode || error.error?.code || error.code || 'provider_error');
                return res.status(502).json({
                    success: false,
                    message: 'Razorpay could not initialize the TEST payment. Check the backend TEST credentials and try again.'
                });
            }
            if (!razorpayOrder?.id) {
                return res.status(502).json({ success: false, message: 'Razorpay did not return a valid TEST order.' });
            }
            await prisma.payment.updateMany({
                where: { id: payment.id, razorpayOrderId: null },
                data: { razorpayOrderId: razorpayOrder.id }
            });
            payment = await prisma.payment.findUnique({ where: { intentKey: order.id } });
        }

        const providerOrderPayments = getProviderCollection(await client.orders.fetchPayments(payment.razorpayOrderId));
        const capturedOrderPayment = providerOrderPayments.find(isCaptured);
        if (capturedOrderPayment) {
            const verifiedProviderPayment = await client.payments.fetch(capturedOrderPayment.id);
            const settled = await settleCapturedPayment(payment, verifiedProviderPayment);
            return res.json({
                success: true,
                payment: toPublicPayment(settled.payment),
                orderStatus: settled.orderStatus,
                fulfillmentIssue: settled.fulfillmentIssue,
                key_id: keyId
            });
        }
        if (providerOrderPayments.some(isInFlight)) {
            return res.status(409).json({
                success: false,
                message: 'A Razorpay payment is still processing. Wait for its result before choosing another method.'
            });
        }

        if (payment.razorpayQrCodeId) {
            const existingQrPayments = getProviderCollection(
                await client.qrCode.fetchAllPayments(payment.razorpayQrCodeId, { count: 100 })
            );
            const capturedQrPayment = existingQrPayments.find(isCaptured);
            if (capturedQrPayment) {
                const verifiedProviderPayment = await client.payments.fetch(capturedQrPayment.id);
                const settled = await settleCapturedPayment(payment, verifiedProviderPayment, null, null);
                return res.json({
                    success: true,
                    payment: toPublicPayment(settled.payment),
                    orderStatus: settled.orderStatus,
                    fulfillmentIssue: settled.fulfillmentIssue,
                    key_id: keyId
                });
            }
            if (existingQrPayments.some(isInFlight)) {
                return res.status(409).json({
                    success: false,
                    message: 'A QR payment is still processing. Wait for its result before trying again.'
                });
            }

            const qrCode = await client.qrCode.fetch(payment.razorpayQrCodeId);
            if (qrCode.status === 'active') {
                return res.json({
                    success: true,
                    payment: toPublicPayment(payment),
                    key_id: keyId
                });
            }
        }

        let qrCode;
        try {
            qrCode = await client.qrCode.create({
                type: 'upi_qr',
                name: `FarmChain ${order.id.slice(-12)}`,
                usage: 'single_use',
                fixed_amount: true,
                payment_amount: amountInPaise,
                description: `FarmChain Assist order ${order.id}`,
                close_by: Math.floor(Date.now() / 1000) + (2 * 60 * 60) - 60,
                notes: { farmchain_order_id: order.id }
            });
        } catch (error) {
            console.error('Razorpay TEST QR creation failed:', error.statusCode || error.error?.code || error.code || 'provider_error');
            return res.status(201).json({
                success: true,
                payment: toPublicPayment(payment),
                key_id: keyId,
                qrCodeError: 'QR payments are not available for this Razorpay TEST account. You can still use Razorpay Checkout.'
            });
        }

        if (!qrCode?.id || !qrCode.image_url) {
            return res.status(502).json({
                success: false,
                message: 'Razorpay did not return a usable QR code. Retry or use Razorpay Checkout.'
            });
        }

        const previousQrId = payment.razorpayQrCodeId || null;
        const previousQrStatus = payment.razorpayQrStatus || null;
        const qrSaved = await prisma.payment.updateMany({
            where: {
                id: payment.id,
                razorpayQrCodeId: previousQrId,
                razorpayQrStatus: previousQrStatus,
                activePaymentMethod: payment.activePaymentMethod || null
            },
            data: {
                razorpayQrCodeId: qrCode.id,
                razorpayQrImageUrl: qrCode.image_url,
                razorpayQrExpiresAt: qrCode.close_by ? new Date(qrCode.close_by * 1000) : null,
                razorpayQrStatus: 'ACTIVE',
                activePaymentMethod: 'QR'
            }
        });
        if (qrSaved.count !== 1) {
            await client.qrCode.close(qrCode.id);
            payment = await prisma.payment.findUnique({ where: { intentKey: order.id } });
            return res.json({ success: true, payment: toPublicPayment(payment), key_id: keyId });
        }
        payment = await prisma.payment.findUnique({ where: { intentKey: order.id } });
        res.status(201).json({
            success: true,
            payment: toPublicPayment(payment),
            key_id: keyId
        });
    } catch (error) {
        return respondWithConfigurationError(res, error, 'Payment creation error:');
    }
};

// GET /api/payments/order/:orderId/qr-status
exports.getQrPaymentStatus = async (req, res) => {
    try {
        const order = await prisma.order.findFirst({
            where: { id: req.params.orderId, buyerId: req.user.userId },
            include: { items: { select: { status: true } } }
        });
        if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });

        let payment = await findOrderPayment(order.id);
        if (!payment) return res.status(404).json({ success: false, message: 'Payment has not been initialized.' });
        if (payment.status === 'PAID') {
            return res.json({
                success: true,
                payment: toPublicPayment(payment),
                orderStatus: order.status,
                attemptStatus: 'CAPTURED'
            });
        }
        if (isFulfilledOrder(order)) {
            return res.json({
                success: true,
                payment: toPublicPayment(payment, order),
                orderStatus: order.status,
                attemptStatus: 'FULFILLED'
            });
        }
        if (!payment.razorpayQrCodeId) {
            return res.json({
                success: true,
                payment: toPublicPayment(payment),
                attemptStatus: 'UNAVAILABLE'
            });
        }

        const client = getRazorpayClient();
        const qrPayments = getProviderCollection(
            await client.qrCode.fetchAllPayments(payment.razorpayQrCodeId, { count: 100 })
        );
        const capturedQrPayment = qrPayments.find(isCaptured);
        if (capturedQrPayment) {
            const providerPayment = await client.payments.fetch(capturedQrPayment.id);
            const settled = await settleCapturedPayment(payment, providerPayment, null, null);
            return res.json({
                success: true,
                payment: toPublicPayment(settled.payment),
                orderStatus: settled.orderStatus,
                fulfillmentIssue: settled.fulfillmentIssue,
                attemptStatus: 'CAPTURED'
            });
        }

        const inFlight = qrPayments.some(isInFlight);
        const failed = qrPayments.some((providerPayment) => providerPayment.status === 'failed');
        let qrStatus = payment.razorpayQrStatus;
        if (!inFlight && qrStatus === 'ACTIVE') {
            const qrCode = await client.qrCode.fetch(payment.razorpayQrCodeId);
            if (qrCode.status !== 'active') {
                qrStatus = 'CLOSED';
                await prisma.payment.updateMany({
                    where: {
                        id: payment.id,
                        razorpayQrCodeId: payment.razorpayQrCodeId,
                        razorpayQrStatus: 'ACTIVE',
                        activePaymentMethod: 'QR'
                    },
                    data: { razorpayQrStatus: qrStatus, activePaymentMethod: 'NONE' }
                });
                payment = await findOrderPayment(order.id);
                qrStatus = payment.razorpayQrStatus;
            }
        }

        res.json({
            success: true,
            payment: { ...toPublicPayment(payment), qrCodeStatus: qrStatus },
            orderStatus: order.status,
            attemptStatus: inFlight ? 'PENDING' : failed ? 'FAILED' : qrStatus === 'CLOSED' ? 'EXPIRED' : 'PENDING'
        });
    } catch (error) {
        return respondWithConfigurationError(res, error, 'QR payment status error:');
    }
};

// POST /api/payments/order/:orderId/checkout
exports.prepareCheckout = async (req, res) => {
    try {
        const { keyId } = getRazorpayConfig();
        const order = await prisma.order.findFirst({
            where: { id: req.params.orderId, buyerId: req.user.userId },
            include: { items: { select: { status: true } } }
        });
        if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });

        let payment = await findOrderPayment(order.id);
        if (!payment?.razorpayOrderId) {
            return res.status(409).json({ success: false, message: 'Initialize the payment before opening Razorpay Checkout.' });
        }
        if (payment.status === 'PAID') {
            return res.json({ success: true, payment: toPublicPayment(payment), alreadyPaid: true });
        }
        if (order.status !== 'PENDING' || isFulfilledOrder(order)) {
            return res.status(409).json({
                success: false,
                message: 'This order is already in fulfillment and cannot accept a new payment.'
            });
        }

        const client = getRazorpayClient();
        const orderPayments = getProviderCollection(await client.orders.fetchPayments(payment.razorpayOrderId));
        const capturedOrderPayment = orderPayments.find(isCaptured);
        if (capturedOrderPayment) {
            const providerPayment = await client.payments.fetch(capturedOrderPayment.id);
            const settled = await settleCapturedPayment(payment, providerPayment);
            return res.json({
                success: true,
                payment: toPublicPayment(settled.payment),
                orderStatus: settled.orderStatus,
                fulfillmentIssue: settled.fulfillmentIssue,
                alreadyPaid: true
            });
        }
        if (orderPayments.some(isInFlight)) {
            return res.status(409).json({
                success: false,
                message: 'A Razorpay payment is still processing. Wait for its result before trying again.'
            });
        }

        if (payment.razorpayQrCodeId && payment.razorpayQrStatus === 'ACTIVE') {
            const qrPayments = getProviderCollection(
                await client.qrCode.fetchAllPayments(payment.razorpayQrCodeId, { count: 100 })
            );
            const capturedQrPayment = qrPayments.find(isCaptured);
            if (capturedQrPayment) {
                const providerPayment = await client.payments.fetch(capturedQrPayment.id);
                const settled = await settleCapturedPayment(payment, providerPayment, null, null);
                return res.json({
                    success: true,
                    payment: toPublicPayment(settled.payment),
                    orderStatus: settled.orderStatus,
                    fulfillmentIssue: settled.fulfillmentIssue,
                    alreadyPaid: true
                });
            }
            if (qrPayments.some(isInFlight)) {
                return res.status(409).json({
                    success: false,
                    message: 'A QR payment is still processing. Wait for its result before choosing Checkout.'
                });
            }

            const qrCode = await client.qrCode.fetch(payment.razorpayQrCodeId);
            if (qrCode.status === 'active') await client.qrCode.close(payment.razorpayQrCodeId);
            const closedQr = await prisma.payment.updateMany({
                where: {
                    id: payment.id,
                    razorpayQrCodeId: payment.razorpayQrCodeId,
                    razorpayQrStatus: 'ACTIVE',
                    activePaymentMethod: 'QR'
                },
                data: { razorpayQrStatus: 'CLOSED' }
            });
            if (closedQr.count !== 1) {
                return res.status(409).json({
                    success: false,
                    message: 'The available payment method changed. Refresh the order and try again.'
                });
            }
            payment = await findOrderPayment(order.id);
        }

        const methodActivated = await prisma.payment.updateMany({
            where: {
                id: payment.id,
                razorpayQrCodeId: payment.razorpayQrCodeId || null,
                razorpayQrStatus: payment.razorpayQrStatus || null,
                activePaymentMethod: payment.activePaymentMethod || null
            },
            data: {
                activePaymentMethod: 'CHECKOUT',
                ...(payment.razorpayQrCodeId ? { razorpayQrStatus: 'CLOSED' } : {})
            }
        });
        if (methodActivated.count !== 1) {
            return res.status(409).json({
                success: false,
                message: 'The available payment method changed. Refresh the order and try again.'
            });
        }

        const latestPayment = await findOrderPayment(order.id);
        res.json({
            success: true,
            payment: toPublicPayment(latestPayment),
            key_id: keyId,
            alreadyPaid: false
        });
    } catch (error) {
        return respondWithConfigurationError(res, error, 'Razorpay Checkout preparation error:');
    }
};

// POST /api/payments/order/:orderId/checkout/cancel
exports.cancelCheckout = async (req, res) => {
    try {
        const order = await prisma.order.findFirst({
            where: { id: req.params.orderId, buyerId: req.user.userId }
        });
        if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });

        const payment = await findOrderPayment(order.id);
        if (!payment) return res.status(404).json({ success: false, message: 'Payment has not been initialized.' });
        if (payment.status === 'PAID') {
            return res.json({ success: true, payment: toPublicPayment(payment), alreadyPaid: true });
        }
        if (payment.activePaymentMethod !== 'CHECKOUT') {
            return res.json({ success: true, payment: toPublicPayment(payment) });
        }

        const client = getRazorpayClient();
        if (payment.razorpayQrCodeId) {
            const qrPayments = getProviderCollection(
                await client.qrCode.fetchAllPayments(payment.razorpayQrCodeId, { count: 100 })
            );
            const capturedQrPayment = qrPayments.find(isCaptured);
            if (capturedQrPayment) {
                const providerPayment = await client.payments.fetch(capturedQrPayment.id);
                const settled = await settleCapturedPayment(payment, providerPayment, null, null);
                return res.json({
                    success: true,
                    payment: toPublicPayment(settled.payment),
                    orderStatus: settled.orderStatus,
                    fulfillmentIssue: settled.fulfillmentIssue,
                    alreadyPaid: true
                });
            }
            if (qrPayments.some(isInFlight)) {
                return res.status(409).json({
                    success: false,
                    message: 'A QR payment is still processing. Wait for its result before switching methods.'
                });
            }
        }

        const orderPayments = getProviderCollection(await client.orders.fetchPayments(payment.razorpayOrderId));
        const capturedPayment = orderPayments.find(isCaptured);
        if (capturedPayment) {
            const providerPayment = await client.payments.fetch(capturedPayment.id);
            const settled = await settleCapturedPayment(payment, providerPayment);
            return res.json({
                success: true,
                payment: toPublicPayment(settled.payment),
                orderStatus: settled.orderStatus,
                fulfillmentIssue: settled.fulfillmentIssue,
                alreadyPaid: true
            });
        }
        if (orderPayments.some(isInFlight)) {
            return res.status(409).json({
                success: false,
                message: 'A Razorpay payment is still processing. Wait for its result before switching methods.'
            });
        }

        const cancelled = await prisma.payment.updateMany({
            where: { id: payment.id, activePaymentMethod: 'CHECKOUT' },
            data: { activePaymentMethod: 'NONE' }
        });
        if (cancelled.count !== 1) {
            return res.status(409).json({
                success: false,
                message: 'The payment session changed. Refresh the order before trying again.'
            });
        }

        res.json({
            success: true,
            payment: toPublicPayment(await findOrderPayment(order.id))
        });
    } catch (error) {
        return respondWithConfigurationError(res, error, 'Razorpay Checkout cancellation error:');
    }
};

// POST /api/payments/verify
exports.verifyPayment = async (req, res) => {
    try {
        const { orderId, razorpay_payment_id: paymentId, razorpay_order_id: razorpayOrderId, razorpay_signature: signature } = req.body || {};
        if (!orderId || !paymentId || !razorpayOrderId || !signature) {
            return res.status(400).json({ success: false, message: 'Missing required payment fields.' });
        }

        const payment = await prisma.payment.findFirst({
            where: {
                orderId,
                razorpayOrderId,
                order: { buyerId: req.user.userId }
            }
        });
        if (!payment) {
            return res.status(404).json({ success: false, message: 'Payment tracking record not found or mismatched.' });
        }

        if (payment.status === 'PAID' && payment.transactionId === paymentId) {
            return res.json({ success: true, payment: toPublicPayment(payment), alreadyPaid: true });
        }
        if (payment.status === 'PAID') {
            return res.status(409).json({ success: false, message: 'This order already has a verified payment.' });
        }

        const { keySecret } = getRazorpayConfig();
        const expectedSignature = crypto.createHmac('sha256', keySecret)
            .update(`${razorpayOrderId}|${paymentId}`)
            .digest('hex');
        if (!isValidHexSignature(expectedSignature, signature)) {
            return res.status(400).json({ success: false, message: 'Invalid payment signature.' });
        }

        let providerPayment;
        try {
            providerPayment = await getRazorpayClient().payments.fetch(paymentId);
        } catch (error) {
            console.error('Razorpay payment verification lookup failed:', error.statusCode || error.error?.code || error.code || 'provider_error');
            return res.status(502).json({ success: false, message: 'Razorpay could not confirm the payment. Refresh and check its status.' });
        }

        if (providerPayment.order_id !== razorpayOrderId ||
            providerPayment.amount !== Math.round(payment.amount * 100) ||
            providerPayment.currency !== payment.currency) {
            return res.status(400).json({ success: false, message: 'Razorpay payment details do not match this order.' });
        }
        if (!isCaptured(providerPayment)) {
            return res.status(409).json({
                success: false,
                message: 'Razorpay has not captured this payment yet. Its status remains pending.'
            });
        }

        const settled = await settleCapturedPayment(payment, providerPayment, signature);
        res.json({
            success: true,
            message: 'Payment verified successfully.',
            payment: toPublicPayment(settled.payment),
            orderStatus: settled.orderStatus,
            fulfillmentIssue: settled.fulfillmentIssue
        });
    } catch (error) {
        if (error.code === 'PAYMENT_NOT_CAPTURED') {
            return res.status(409).json({ success: false, message: error.message });
        }
        if (error.message === 'DUPLICATE_CAPTURE') {
            return res.status(409).json({ success: false, message: 'This order already has a verified payment.' });
        }
        return respondWithConfigurationError(res, error, 'Payment verification error:');
    }
};
