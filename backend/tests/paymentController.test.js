const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { beforeEach, test } = require('node:test');

const payments = [];
const providerOrderCalls = [];
const providerQrCalls = [];
const providerPayments = new Map();
const products = [{ id: 'product-1', quantity: 10, status: 'AVAILABLE' }];
let providerOrderPayments = [];
let providerQrPayments = [];
let providerOrderError = null;
let providerQrError = null;
let qrStatus = 'active';
let qrCloseCalls = 0;
let nextProviderOrderId = 1;
let nextQrId = 1;

const order = {
    id: 'order-local-1',
    buyerId: 'buyer-1',
    totalAmount: 125,
    status: 'PENDING',
    items: [{
        id: 'item-1',
        orderId: 'order-local-1',
        productId: 'product-1',
        quantity: 2,
        status: 'PENDING'
    }]
};
const cartItems = [{
    id: 'cart-item-1',
    buyerId: 'buyer-1',
    productId: 'product-1',
    quantity: 2
}];

const prismaMock = {
    order: {
        findFirst: async ({ where }) => (
            where.id === order.id && (!where.buyerId || where.buyerId === order.buyerId)
                ? { ...order }
                : null
        ),
        update: async ({ data }) => Object.assign(order, data)
    },
    payment: {
        findMany: async ({ where }) => payments.filter((payment) =>
            Object.entries(where || {}).every(([key, value]) =>
                value === null ? payment[key] === null || payment[key] === undefined : payment[key] === value
            )
        ),
        findUnique: async ({ where, include }) => {
            const payment = payments.find((candidate) =>
                (where.intentKey && candidate.intentKey === where.intentKey) ||
                (where.id && candidate.id === where.id) ||
                (where.razorpayOrderId && candidate.razorpayOrderId === where.razorpayOrderId)
            );
            if (!payment) return null;
            return include?.order
                ? { ...payment, order: { ...order, items: order.items.map((item) => ({ ...item })) } }
                : payment;
        },
        findFirst: async ({ where, include }) => {
            const payment = payments.find((candidate) =>
                (!where.orderId || candidate.orderId === where.orderId) &&
                (!where.razorpayOrderId || candidate.razorpayOrderId === where.razorpayOrderId) &&
                (!where.status?.in || where.status.in.includes(candidate.status)) &&
                (!where.order?.buyerId || order.buyerId === where.order.buyerId)
            );
            if (!payment) return null;
            return include?.order ? { ...payment, order: { ...order } } : payment;
        },
        create: async ({ data }) => {
            if (payments.some((payment) => payment.intentKey === data.intentKey)) {
                throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
            }
            const payment = { id: `payment-${payments.length + 1}`, createdAt: new Date(), ...data };
            payments.push(payment);
            return payment;
        },
        update: async ({ where, data }) => {
            const payment = payments.find((candidate) => candidate.id === where.id);
            if (!payment) throw new Error('Payment not found');
            Object.assign(payment, data);
            return payment;
        },
        updateMany: async ({ where, data }) => {
            const payment = payments.find((candidate) =>
                Object.entries(where || {}).every(([key, value]) =>
                    value === null ? candidate[key] === null || candidate[key] === undefined : candidate[key] === value
                )
            );
            if (!payment) return { count: 0 };
            Object.assign(payment, data);
            return { count: 1 };
        }
    },
    product: {
        findUnique: async ({ where }) => products.find((product) => product.id === where.id) || null,
        updateMany: async ({ where, data }) => {
            const product = products.find((entry) => entry.id === where.id);
            if (!product || product.status !== where.status || product.quantity < where.quantity.gte) {
                return { count: 0 };
            }
            product.quantity -= data.quantity.decrement;
            return { count: 1 };
        },
        update: async ({ where, data }) => {
            const product = products.find((entry) => entry.id === where.id);
            Object.assign(product, data);
            return product;
        }
    },
    orderItem: {
        updateMany: async ({ where, data }) => {
            order.items.forEach((item) => {
                if (item.orderId === where.orderId && item.status === where.status) Object.assign(item, data);
            });
        }
    },
    cartItem: {
        deleteMany: async ({ where }) => {
            const index = cartItems.findIndex((item) =>
                item.buyerId === where.buyerId &&
                item.productId === where.productId &&
                item.quantity === where.quantity
            );
            if (index >= 0) cartItems.splice(index, 1);
        }
    },
    $transaction: async (callback) => callback(prismaMock)
};

class MockRazorpay {
    constructor(options) {
        this.options = options;
        this.orders = {
            create: async (data) => {
                providerOrderCalls.push(data);
                if (providerOrderError) throw providerOrderError;
                return { id: `order_test_${nextProviderOrderId++}` };
            },
            fetchPayments: async () => ({ items: providerOrderPayments })
        };
        this.qrCode = {
            create: async (data) => {
                providerQrCalls.push(data);
                if (providerQrError) throw providerQrError;
                qrStatus = 'active';
                return {
                    id: `qr_test_${nextQrId++}`,
                    image_url: 'https://rzp.io/i/test-qr',
                    close_by: 2000000000
                };
            },
            fetch: async (id) => ({ id, status: qrStatus }),
            fetchAllPayments: async () => ({ items: providerQrPayments }),
            close: async (id) => {
                qrCloseCalls += 1;
                qrStatus = 'closed';
                return { id, status: 'closed' };
            }
        };
        this.payments = {
            fetch: async (id) => providerPayments.get(id)
        };
    }
}

const dbModulePath = require.resolve('../src/config/db');
require.cache[dbModulePath] = {
    id: dbModulePath,
    filename: dbModulePath,
    loaded: true,
    exports: prismaMock
};

const razorpayModulePath = require.resolve('razorpay');
require.cache[razorpayModulePath] = {
    id: razorpayModulePath,
    filename: razorpayModulePath,
    loaded: true,
    exports: MockRazorpay
};

const controller = require('../src/controllers/paymentController');
const keySecret = 'unit-test-only-not-a-real-credential';

const invoke = async (handler, { userId = 'buyer-1', params = {}, body = {} } = {}) => {
    const response = {
        statusCode: 200,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(payload) {
            this.payload = payload;
            return this;
        }
    };
    await handler({ user: { userId }, params, body }, response);
    return response;
};

const createIntent = () => invoke(controller.createPayment, { params: { orderId: order.id } });
const signatureFor = (razorpayOrderId, paymentId) => crypto.createHmac('sha256', keySecret)
    .update(`${razorpayOrderId}|${paymentId}`)
    .digest('hex');
const capturedCheckoutPayment = (id = 'pay_test_1') => ({
    id,
    order_id: 'order_test_1',
    amount: 12500,
    currency: 'INR',
    status: 'captured',
    captured: true
});

beforeEach(() => {
    payments.length = 0;
    providerOrderCalls.length = 0;
    providerQrCalls.length = 0;
    providerPayments.clear();
    providerOrderPayments = [];
    providerQrPayments = [];
    providerOrderError = null;
    providerQrError = null;
    qrStatus = 'active';
    qrCloseCalls = 0;
    nextProviderOrderId = 1;
    nextQrId = 1;
    order.status = 'PENDING';
    order.items[0].status = 'PENDING';
    products[0].quantity = 10;
    products[0].status = 'AVAILABLE';
    cartItems.splice(0, cartItems.length, {
        id: 'cart-item-1',
        buyerId: 'buyer-1',
        productId: 'product-1',
        quantity: 2
    });
    process.env.RAZORPAY_KEY_ID = 'rzp_test_unitTestKey123';
    process.env.RAZORPAY_KEY_SECRET = keySecret;
});

test('rejects placeholder keys instead of creating fake Razorpay orders', async () => {
    process.env.RAZORPAY_KEY_ID = 'rzp_test_farmchain2026';
    const response = await createIntent();
    assert.equal(response.statusCode, 503);
    assert.match(response.payload.message, /valid test key/i);
    assert.equal(providerOrderCalls.length, 0);
});

test('creates a fixed-amount Razorpay TEST order and genuine single-use QR code', async () => {
    const response = await createIntent();
    assert.equal(response.statusCode, 201);
    assert.equal(response.payload.key_id, process.env.RAZORPAY_KEY_ID);
    assert.equal(response.payload.payment.amount, 125);
    assert.equal(response.payload.payment.status, 'PENDING');
    assert.equal(response.payload.payment.razorpayOrderId, 'order_test_1');
    assert.equal(response.payload.payment.qrCodeImageUrl, 'https://rzp.io/i/test-qr');
    assert.equal(providerOrderCalls[0].amount, 12500);
    assert.equal(providerOrderCalls[0].currency, 'INR');
    assert.equal(providerOrderCalls[0].receipt, `fc_${order.id}`);
    assert.equal(providerQrCalls[0].payment_amount, 12500);
    assert.equal(providerQrCalls[0].usage, 'single_use');
    assert.equal(providerQrCalls[0].fixed_amount, true);
    assert.equal(providerQrCalls[0].notes.farmchain_order_id, order.id);
});

test('reuses the existing payment and QR instead of creating duplicate intents', async () => {
    await createIntent();
    const secondResponse = await createIntent();

    assert.equal(secondResponse.statusCode, 200);
    assert.equal(secondResponse.payload.payment.razorpayOrderId, 'order_test_1');
    assert.equal(providerOrderCalls.length, 1);
    assert.equal(providerQrCalls.length, 1);
});

test('blocks new payment attempts for fulfilled orders with a pending payment record', async () => {
    await createIntent();
    for (const status of ['COMPLETED', 'DELIVERED', 'FULFILLED']) {
        order.status = status;
        const qrRetry = await createIntent();
        const checkoutRetry = await invoke(controller.prepareCheckout, { params: { orderId: order.id } });
        assert.equal(qrRetry.statusCode, 409);
        assert.equal(checkoutRetry.statusCode, 409);
    }
    assert.equal(payments[0].status, 'PENDING');
    assert.equal(providerOrderCalls.length, 1);
    assert.equal(providerQrCalls.length, 1);
});

test('displays fulfilled legacy orders as complete without changing the recorded payment status', async () => {
    await createIntent();
    for (const status of ['COMPLETED', 'DELIVERED', 'FULFILLED']) {
        order.status = status;
        const response = await invoke(controller.getPaymentStatus, { params: { orderId: order.id } });
        assert.equal(response.statusCode, 200);
        assert.equal(response.payload.payment.status, 'PENDING');
        assert.equal(response.payload.payment.displayStatus, 'COMPLETED');
        assert.equal(response.payload.payment.displayStatusSource, 'ORDER_FULFILLMENT');
    }
    assert.equal(payments[0].status, 'PENDING');
});

test('reports completed fulfillment when every order item is complete and no payment row exists', async () => {
    order.items[0].status = 'COMPLETED';

    const response = await invoke(controller.getPaymentStatus, { params: { orderId: order.id } });
    const retry = await createIntent();

    assert.equal(response.statusCode, 200);
    assert.equal(response.payload.payment.status, 'COMPLETED');
    assert.equal(response.payload.payment.id, null);
    assert.equal(response.payload.payment.displayStatusSource, 'ORDER_FULFILLMENT');
    assert.equal(retry.statusCode, 409);
    assert.equal(providerOrderCalls.length, 0);
});

test('keeps Checkout available when this TEST account cannot create QR codes', async () => {
    providerQrError = Object.assign(new Error('QR feature unavailable'), { statusCode: 400 });
    const response = await createIntent();

    assert.equal(response.statusCode, 201);
    assert.equal(response.payload.success, true);
    assert.equal(response.payload.payment.razorpayOrderId, 'order_test_1');
    assert.match(response.payload.qrCodeError, /Checkout/);
    assert.equal(response.payload.payment.status, 'PENDING');
});

test('does not open Checkout until the active QR has no in-flight payment and is closed', async () => {
    await createIntent();
    providerQrPayments = [{
        id: 'pay_pending_qr',
        amount: 12500,
        currency: 'INR',
        status: 'authorized',
        captured: false
    }];

    const blocked = await invoke(controller.prepareCheckout, { params: { orderId: order.id } });
    assert.equal(blocked.statusCode, 409);
    assert.equal(qrCloseCalls, 0);

    providerQrPayments = [];
    const prepared = await invoke(controller.prepareCheckout, { params: { orderId: order.id } });
    assert.equal(prepared.statusCode, 200);
    assert.equal(prepared.payload.key_id, process.env.RAZORPAY_KEY_ID);
    assert.equal(prepared.payload.payment.qrCodeStatus, 'CLOSED');
    assert.equal(qrCloseCalls, 1);
});

test('releases Checkout only after its payment is no longer in flight and can reopen QR', async () => {
    await createIntent();
    const prepared = await invoke(controller.prepareCheckout, { params: { orderId: order.id } });
    assert.equal(prepared.statusCode, 200);
    assert.equal(prepared.payload.payment.activePaymentMethod, 'CHECKOUT');

    providerQrPayments = [{
        id: 'pay_pending_qr',
        amount: 12500,
        currency: 'INR',
        status: 'authorized',
        captured: false
    }];
    const qrBlocked = await invoke(controller.cancelCheckout, { params: { orderId: order.id } });
    assert.equal(qrBlocked.statusCode, 409);
    assert.equal(payments[0].activePaymentMethod, 'CHECKOUT');

    providerQrPayments = [];
    providerOrderPayments = [{
        id: 'pay_pending_checkout',
        amount: 12500,
        currency: 'INR',
        status: 'authorized',
        captured: false
    }];
    const blocked = await invoke(controller.cancelCheckout, { params: { orderId: order.id } });
    assert.equal(blocked.statusCode, 409);
    assert.equal(payments[0].activePaymentMethod, 'CHECKOUT');

    providerOrderPayments = [{
        id: 'pay_failed_checkout',
        amount: 12500,
        currency: 'INR',
        status: 'failed',
        captured: false
    }];
    const cancelled = await invoke(controller.cancelCheckout, { params: { orderId: order.id } });
    assert.equal(cancelled.statusCode, 200);
    assert.equal(cancelled.payload.payment.activePaymentMethod, 'NONE');

    const qr = await createIntent();
    assert.equal(qr.statusCode, 201);
    assert.equal(qr.payload.payment.activePaymentMethod, 'QR');
    assert.equal(qr.payload.payment.qrCodeStatus, 'ACTIVE');
});

test('keeps QR payments pending until Razorpay reports a captured matching amount', async () => {
    await createIntent();
    const pending = await invoke(controller.getQrPaymentStatus, { params: { orderId: order.id } });
    assert.equal(pending.statusCode, 200);
    assert.equal(pending.payload.attemptStatus, 'PENDING');
    assert.equal(payments[0].status, 'PENDING');

    const capturedQrPayment = {
        id: 'pay_qr_captured',
        amount: 12500,
        currency: 'INR',
        status: 'captured',
        captured: true,
        order_id: null
    };
    providerQrPayments = [capturedQrPayment];
    providerPayments.set(capturedQrPayment.id, capturedQrPayment);

    const verified = await invoke(controller.getQrPaymentStatus, { params: { orderId: order.id } });
    assert.equal(verified.statusCode, 200);
    assert.equal(verified.payload.payment.status, 'PAID');
    assert.equal(verified.payload.orderStatus, 'CONFIRMED');
    assert.equal(payments[0].transactionId, 'pay_qr_captured');
    assert.equal(order.status, 'CONFIRMED');
    assert.equal(products[0].quantity, 8);
    assert.equal(cartItems.length, 0);
});

test('reports failed QR attempts without marking the payment or order paid', async () => {
    await createIntent();
    providerQrPayments = [{
        id: 'pay_failed_qr',
        amount: 12500,
        currency: 'INR',
        status: 'failed',
        captured: false
    }];

    const response = await invoke(controller.getQrPaymentStatus, { params: { orderId: order.id } });

    assert.equal(response.statusCode, 200);
    assert.equal(response.payload.attemptStatus, 'FAILED');
    assert.equal(response.payload.payment.status, 'PENDING');
    assert.equal(payments[0].activePaymentMethod, 'QR');
    assert.equal(order.status, 'PENDING');
    assert.equal(products[0].quantity, 10);
    assert.equal(cartItems.length, 1);
});
test('requires a valid signature and a captured matching Checkout payment', async () => {
    await createIntent();
    const badSignature = await invoke(controller.verifyPayment, {
        body: {
            orderId: order.id,
            razorpay_payment_id: 'pay_test_1',
            razorpay_order_id: 'order_test_1',
            razorpay_signature: 'invalid'
        }
    });
    assert.equal(badSignature.statusCode, 400);
    assert.equal(payments[0].status, 'PENDING');

    providerPayments.set('pay_test_1', {
        ...capturedCheckoutPayment(),
        status: 'authorized',
        captured: false
    });
    const signature = signatureFor('order_test_1', 'pay_test_1');
    const notCaptured = await invoke(controller.verifyPayment, {
        body: {
            orderId: order.id,
            razorpay_payment_id: 'pay_test_1',
            razorpay_order_id: 'order_test_1',
            razorpay_signature: signature
        }
    });
    assert.equal(notCaptured.statusCode, 409);
    assert.equal(payments[0].status, 'PENDING');

    providerPayments.set('pay_test_1', capturedCheckoutPayment());
    const verified = await invoke(controller.verifyPayment, {
        body: {
            orderId: order.id,
            razorpay_payment_id: 'pay_test_1',
            razorpay_order_id: 'order_test_1',
            razorpay_signature: signature
        }
    });
    assert.equal(verified.statusCode, 200);
    assert.equal(verified.payload.payment.status, 'PAID');
    assert.equal(order.status, 'CONFIRMED');
    assert.equal(products[0].quantity, 8);
    assert.equal(cartItems.length, 0);
});
