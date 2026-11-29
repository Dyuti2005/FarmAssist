const assert = require('node:assert/strict');
const { beforeEach, test } = require('node:test');

const orders = [];
const cartItems = [{
    id: 'cart-item-1',
    buyerId: 'buyer-1',
    productId: 'product-1',
    quantity: 2,
    product: {
        id: 'product-1',
        productName: 'Tomatoes',
        quantity: 20,
        price: 25,
        unit: 'kg',
        status: 'AVAILABLE',
        crop: { variety: 'Hybrid' }
    }
}];
let nextOrderId = 1;
let createCount = 0;

const prismaMock = {
    cartItem: {
        findMany: async () => cartItems.map((item) => ({ ...item, product: { ...item.product } }))
    },
    order: {
        findUnique: async ({ where }) => orders.find((order) => order.checkoutKey === where.checkoutKey) || null,
        create: async ({ data }) => {
            if (orders.some((order) => order.checkoutKey === data.checkoutKey)) {
                throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
            }
            createCount += 1;
            const order = {
                id: `order-${nextOrderId++}`,
                buyerId: data.buyer.connect.id,
                checkoutKey: data.checkoutKey,
                totalAmount: data.totalAmount,
                status: data.status,
                items: data.items.create.map((item, index) => ({ id: `order-item-${index + 1}`, ...item }))
            };
            orders.push(order);
            return order;
        }
    },
    $transaction: async (callback) => callback(prismaMock)
};

const dbModulePath = require.resolve('../src/config/db');
require.cache[dbModulePath] = {
    id: dbModulePath,
    filename: dbModulePath,
    loaded: true,
    exports: prismaMock
};

const controller = require('../src/controllers/orderController');

const invoke = async () => {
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
    await controller.createOrder({ user: { userId: 'buyer-1' } }, response);
    return response;
};

beforeEach(() => {
    orders.length = 0;
    nextOrderId = 1;
    createCount = 0;
    cartItems[0].product.quantity = 20;
});

test('creates an unpaid order without consuming stock or clearing the cart', async () => {
    const response = await invoke();

    assert.equal(response.statusCode, 201);
    assert.equal(response.payload.order.status, 'PENDING');
    assert.equal(response.payload.order.totalAmount, 50);
    assert.equal(response.payload.order.items[0].status, 'PENDING');
    assert.equal(cartItems.length, 1);
    assert.equal(cartItems[0].product.quantity, 20);
});

test('returns the same order for concurrent checkout requests with the same cart', async () => {
    const [first, second] = await Promise.all([invoke(), invoke()]);

    assert.equal(createCount, 1);
    assert.equal(orders.length, 1);
    assert.equal(first.payload.order.id, second.payload.order.id);
    assert.equal(first.payload.order.checkoutKey, second.payload.order.checkoutKey);
});
