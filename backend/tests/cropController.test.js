const assert = require('node:assert/strict');
const { beforeEach, test } = require('node:test');

const records = new Map();
const twins = new Map();
let nextId = 1;
const clone = (value) => value && JSON.parse(JSON.stringify(value));

const prismaMock = {
    crop: {
        findMany: async ({ where }) => [...records.values()].filter((crop) => crop.farmerId === where.farmerId).map(clone),
        create: async ({ data }) => {
            const crop = { id: `crop-${nextId++}`, createdAt: new Date(), ...data };
            records.set(crop.id, crop);
            return clone(crop);
        },
        findFirst: async ({ where, include }) => {
            const crop = records.get(where.id);
            if (!crop || (where.farmerId && crop.farmerId !== where.farmerId)) return null;
            const result = clone(crop);
            if (include?._count) result._count = { passports: crop.passports?.length || 0, products: crop.products?.length || 0 };
            if (include?.digitalTwin) result.digitalTwin = twins.has(crop.id) ? { id: crop.id } : null;
            return result;
        },
        update: async ({ where, data }) => {
            const crop = { ...records.get(where.id), ...data };
            records.set(where.id, crop);
            return clone(crop);
        },
        delete: async ({ where }) => {
            const crop = records.get(where.id);
            records.delete(where.id);
            return clone(crop);
        }
    },
    digitalTwinActivity: { deleteMany: async () => ({ count: 0 }) },
    digitalTwinProfile: { delete: async ({ where }) => twins.delete(where.id) },
    $transaction: async (callback) => callback(prismaMock)
};

const dbModulePath = require.resolve('../src/config/db');
require.cache[dbModulePath] = { id: dbModulePath, filename: dbModulePath, loaded: true, exports: prismaMock };
const controller = require('../src/controllers/cropController');

const invoke = async (handler, { userId = 'farmer-1', params = {}, body = {} } = {}) => {
    let statusCode = 200;
    let payload;
    const req = { user: { userId }, params, body };
    const res = {
        status(code) { statusCode = code; return this; },
        json(data) { payload = data; return this; }
    };
    await handler(req, res);
    return { statusCode, payload };
};

beforeEach(() => {
    records.clear();
    twins.clear();
    nextId = 1;
});

test('farmer can create, list, update, and delete owned crop details', async () => {
    const created = await invoke(controller.createCrop, {
        body: {
            cropName: 'Millet', variety: 'Finger millet', cultivationArea: '2.5', soilType: 'loamy',
            irrigationMethod: 'rainfed', status: 'VEGETATIVE', farmerId: 'someone-else'
        }
    });
    assert.equal(created.statusCode, 201);
    assert.equal(created.payload.data.farmerId, 'farmer-1');
    assert.equal(created.payload.data.cultivationArea, 2.5);

    const otherFarmerList = await invoke(controller.getAllCrops, { userId: 'farmer-2' });
    assert.deepEqual(otherFarmerList.payload, []);
    const ownList = await invoke(controller.getAllCrops);
    assert.equal(ownList.payload.length, 1);

    const updated = await invoke(controller.updateCrop, {
        params: { id: created.payload.data.id },
        body: { cropName: 'Improved millet', expectedHarvestDate: '2026-10-31T00:00:00.000Z', farmerId: 'farmer-2' }
    });
    assert.equal(updated.statusCode, 200);
    assert.equal(updated.payload.data.cropName, 'Improved millet');
    assert.equal(updated.payload.data.farmerId, 'farmer-1');

    const removed = await invoke(controller.deleteCrop, { params: { id: created.payload.data.id } });
    assert.equal(removed.statusCode, 200);
    assert.deepEqual((await invoke(controller.getAllCrops)).payload, []);
});

test('invalid crop details are rejected before persistence', async () => {
    const response = await invoke(controller.createCrop, { body: { cropName: ' ', cultivationArea: -1 } });
    assert.equal(response.statusCode, 400);
    assert.equal(records.size, 0);
});

test('linked crop records cannot be deleted', async () => {
    const created = await invoke(controller.createCrop, { body: { cropName: 'Rice' } });
    const crop = records.get(created.payload.data.id);
    crop.passports = [{ id: 'passport-1' }];
    const response = await invoke(controller.deleteCrop, { params: { id: crop.id } });
    assert.equal(response.statusCode, 409);
    assert.equal(records.has(crop.id), true);
});
