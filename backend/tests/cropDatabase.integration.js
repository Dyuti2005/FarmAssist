require('dotenv').config();
const assert = require('node:assert/strict');
const prisma = require('../src/config/db');

async function run() {
    const farmer = await prisma.user.findFirst({ where: { role: 'FARMER' }, select: { id: true } });
    if (!farmer) throw new Error('Cannot run crop database verification: no existing FARMER account was found.');

    const marker = `crop-db-integration-${Date.now()}`;
    try {
        await prisma.$transaction(async (tx) => {
            const created = await tx.crop.create({
                data: {
                    farmerId: farmer.id,
                    cropName: marker,
                    variety: 'Integration check',
                    cultivationArea: 0.25,
                    soilType: 'loamy',
                    irrigationMethod: 'drip',
                    status: 'SEEDLING',
                    sowingDate: new Date('2026-01-02T00:00:00.000Z'),
                    expectedHarvestDate: new Date('2026-06-02T00:00:00.000Z')
                }
            });
            assert.equal(created.farmerId, farmer.id);
            assert.equal(created.cultivationArea, 0.25);
            assert.equal(created.soilType, 'loamy');
            assert.equal(created.irrigationMethod, 'drip');

            const listed = await tx.crop.findMany({ where: { farmerId: farmer.id, cropName: marker } });
            assert.equal(listed.length, 1);
            assert.equal(listed[0].status, 'SEEDLING');

            const updated = await tx.crop.update({
                where: { id: created.id },
                data: { cropName: `${marker}-edited`, cultivationArea: 0.5 }
            });
            assert.equal(updated.cropName, `${marker}-edited`);
            assert.equal(updated.cultivationArea, 0.5);
            assert.equal(updated.farmerId, farmer.id);

            const deleted = await tx.crop.delete({ where: { id: created.id } });
            assert.equal(deleted.id, created.id);
            throw new Error('ROLLBACK_CROP_DB_INTEGRATION');
        });
    } catch (error) {
        if (error.message !== 'ROLLBACK_CROP_DB_INTEGRATION') throw error;
    }

    const persisted = await prisma.crop.findFirst({ where: { farmerId: farmer.id, cropName: marker } });
    assert.equal(persisted, null, 'Integration record must be rolled back, leaving farmer data unchanged.');
    console.log('Crop create/list/update/delete passed against Supabase PostgreSQL; transaction rolled back with no records retained.');
}

run().catch((error) => {
    console.error('Crop database integration verification failed:', error.message);
    process.exitCode = 1;
}).finally(async () => {
    await prisma.$disconnect();
});
