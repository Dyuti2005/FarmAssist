const assert = require('node:assert/strict');
const { beforeEach, test } = require('node:test');

const products = new Map();
const watchlist = new Map();
let createCalls = 0;
const prismaMock = {
    product: {
        findMany: async ({ where }) => [...products.values()].filter((item) => item.farmerId === where.farmerId),
        findUnique: async ({ where }) => products.get(where.id) || null,
        findFirst: async ({ where, include }) => {
            const product = products.get(where.id);
            if (!product || (where.farmerId && product.farmerId !== where.farmerId) || (where.status && product.status !== where.status)) return null;
            return include ? { ...product, _count: { cartItems: product.cartItems || 0, orderItems: product.orderItems || 0, watchlistItems: product.watchlistItems || 0 } } : product;
        },
        create: async ({ data }) => {
            createCalls += 1;
            const product = { id: `product-${createCalls}`, ...data, farmerId: data.farmer.connect.id, cropId: data.crop?.connect.id || null };
            products.set(product.id, product);
            return product;
        },
        update: async ({ where, data }) => {
            const updated = { ...products.get(where.id), ...data };
            products.set(where.id, updated);
            return updated;
        },
        delete: async ({ where }) => products.delete(where.id)
    },
    crop: { findFirst: async ({ where }) => where.farmerId === 'farmer-1' && where.id === 'crop-owned-by-farmer-1' ? { id: where.id } : null },
    cartItem: { count: async ({ where }) => products.get(where.productId)?.cartItems || 0 },
    orderItem: { count: async ({ where }) => products.get(where.productId)?.orderItems || 0 },
    watchlistItem: {
        count: async ({ where }) => products.get(where.productId)?.watchlistItems || 0,
        findMany: async ({ where }) => [...watchlist.values()].filter((item) => item.buyerId === where.buyerId),
        upsert: async ({ where, create }) => {
            const key = `${where.buyerId_productId.buyerId}:${where.buyerId_productId.productId}`;
            if (!watchlist.has(key)) watchlist.set(key, { id: key, ...create, product: products.get(create.productId) });
            return watchlist.get(key);
        },
        findFirst: async ({ where }) => watchlist.get(`${where.buyerId}:${where.productId}`) || null,
        delete: async ({ where }) => watchlist.delete(where.id)
    }
};

const dbPath = require.resolve('../src/config/db');
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: prismaMock };
const productController = require('../src/controllers/productController');
const watchlistController = require('../src/controllers/watchlistController');

const invoke = async (handler, { userId = 'farmer-1', params = {}, body = {} } = {}) => {
    let statusCode = 200;
    let payload;
    const req = { user: { userId }, params, body };
    const res = { status(code) { statusCode = code; return this; }, json(value) { payload = value; return this; } };
    await handler(req, res);
    return { statusCode, payload };
};

beforeEach(() => {
    products.clear();
    watchlist.clear();
    createCalls = 0;
});

test('farmer listing creation rejects another farmer crop association', async () => {
    const result = await invoke(productController.createProduct, {
        body: { cropId: 'crop-owned-by-other', productName: 'Millet', quantity: 20, price: 30, unit: 'kg' }
    });
    assert.equal(result.statusCode, 403);
    assert.equal(createCalls, 0);
});

test('buyer watchlist persists per authenticated buyer and is idempotent', async () => {
    products.set('product-1', { id: 'product-1', farmerId: 'farmer-1', status: 'AVAILABLE' });
    const first = await invoke(watchlistController.addToWatchlist, { userId: 'buyer-1', body: { productId: 'product-1' } });
    const second = await invoke(watchlistController.addToWatchlist, { userId: 'buyer-1', body: { productId: 'product-1' } });
    assert.equal(first.statusCode, 200);
    assert.equal(second.statusCode, 200);
    assert.equal(watchlist.size, 1);
    assert.equal(first.payload.item.buyerId, 'buyer-1');
});

test('buyer can only remove their own watchlist entry', async () => {
    products.set('product-1', { id: 'product-1', farmerId: 'farmer-1', status: 'AVAILABLE' });
    await invoke(watchlistController.addToWatchlist, { userId: 'buyer-1', body: { productId: 'product-1' } });
    const otherBuyer = await invoke(watchlistController.removeFromWatchlist, { userId: 'buyer-2', params: { productId: 'product-1' } });
    assert.equal(otherBuyer.statusCode, 404);
    assert.equal(watchlist.size, 1);
    const owner = await invoke(watchlistController.removeFromWatchlist, { userId: 'buyer-1', params: { productId: 'product-1' } });
    assert.equal(owner.statusCode, 200);
    assert.equal(watchlist.size, 0);
});

test('listing deletion is blocked when it would remove linked order history', async () => {
    products.set('product-1', { id: 'product-1', farmerId: 'farmer-1', orderItems: 1 });
    const result = await invoke(productController.deleteProduct, { params: { id: 'product-1' } });
    assert.equal(result.statusCode, 409);
    assert.equal(products.has('product-1'), true);
});
