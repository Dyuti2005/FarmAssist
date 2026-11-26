require('dotenv').config();
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const prisma = require('../src/config/db');

async function run() {
    const farmer = await prisma.user.findFirst({ where: { role: 'FARMER' }, select: { id: true } });
    if (!farmer) throw new Error('Cannot run crop API verification: no existing FARMER account was found.');
    const token = jwt.sign({ userId: farmer.id, role: 'FARMER' }, process.env.JWT_SECRET || 'fallback_secret', { expiresIn: '5m' });
    const marker = `crop-api-integration-${Date.now()}`;
    const server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}/api/crops`;
    let cropId;

    try {
        const createResponse = await fetch(baseUrl, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                cropName: marker,
                variety: 'API integration check',
                cultivationArea: 0.125,
                soilType: 'loamy',
                irrigationMethod: 'drip',
                status: 'SEEDLING',
                sowingDate: '2026-01-03T00:00:00.000Z',
                expectedHarvestDate: '2026-06-03T00:00:00.000Z',
                farmerId: 'must-be-ignored'
            })
        });
        const createdResponse = await createResponse.json();
        assert.equal(createResponse.status, 201, JSON.stringify(createdResponse));
        cropId = createdResponse.data.id;
        assert.equal(createdResponse.data.farmerId, farmer.id);

        const listResponse = await fetch(baseUrl, { headers: { Authorization: `Bearer ${token}` } });
        const listed = await listResponse.json();
        assert.equal(listResponse.status, 200);
        assert.ok(listed.some((crop) => crop.id === cropId && crop.cultivationArea === 0.125));

        const updateResponse = await fetch(`${baseUrl}/${cropId}`, {
            method: 'PUT',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ variety: 'Updated API check', cultivationArea: 0.25, farmerId: 'must-stay-ignored' })
        });
        const updatedResponse = await updateResponse.json();
        assert.equal(updateResponse.status, 200, JSON.stringify(updatedResponse));
        assert.equal(updatedResponse.data.variety, 'Updated API check');
        assert.equal(updatedResponse.data.farmerId, farmer.id);

        const deleteResponse = await fetch(`${baseUrl}/${cropId}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
        assert.equal(deleteResponse.status, 200, await deleteResponse.text());
        cropId = null;
        console.log('Authenticated Express crop API create/list/update/delete passed against Supabase PostgreSQL.');
    } finally {
        if (cropId) await prisma.crop.deleteMany({ where: { id: cropId, farmerId: farmer.id, cropName: marker } });
        await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
        await prisma.$disconnect();
    }
}

run().catch((error) => {
    console.error('Authenticated crop API integration failed:', error.message);
    process.exitCode = 1;
});
