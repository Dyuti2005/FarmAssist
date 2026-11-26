const prisma = require('../config/db');

const writableFields = ['cropName', 'variety', 'sowingDate', 'expectedHarvestDate', 'quantity', 'cultivationArea', 'soilType', 'irrigationMethod', 'status'];

const respondWithCropError = (res, error, action) => {
    console.error(`Failed to ${action} crop:`, {
        code: error.code,
        message: error.message,
        meta: error.meta
    });
    if (error.code === 'P2022') {
        return res.status(503).json({ message: 'The database is missing crop-detail columns. Apply the pending Prisma migration and retry.' });
    }
    if (error.code === 'P2003') {
        return res.status(401).json({ message: 'The farmer account for this session was not found. Please sign in again.' });
    }
    if (error.code === 'P2000') {
        return res.status(400).json({ message: 'One of the crop details is too long for the database field.' });
    }
    return res.status(500).json({ message: `Failed to ${action} crop details. Please retry or contact support.` });
};

const parseCropData = (body, partial = false) => {
    const data = {};
    for (const field of writableFields) {
        if (!Object.prototype.hasOwnProperty.call(body, field)) continue;
        const value = body[field];
        if (field === 'cropName') {
            if (typeof value !== 'string' || !value.trim()) return { error: 'Crop name is required.' };
            data.cropName = value.trim();
        } else if (['sowingDate', 'expectedHarvestDate'].includes(field)) {
            if (value === null || value === '') {
                data[field] = null;
            } else {
                const date = new Date(value);
                if (Number.isNaN(date.getTime())) return { error: `Invalid ${field}.` };
                data[field] = date;
            }
        } else if (['cultivationArea', 'quantity'].includes(field)) {
            if (value === null || value === '') {
                data[field] = null;
            } else if (!Number.isFinite(Number(value)) || Number(value) <= 0) {
                return { error: `${field} must be a positive number.` };
            } else {
                data[field] = Number(value);
            }
        } else if (field === 'status') {
            if (typeof value !== 'string' || !value.trim() || value.trim().length > 50) return { error: 'Select a valid crop growth stage.' };
            data.status = value.trim();
        } else {
            data[field] = typeof value === 'string' && value.trim() ? value.trim() : null;
        }
    }

    if (!partial && !data.cropName) return { error: 'Crop name is required.' };
    if (Object.keys(data).length === 0) return { error: 'No editable crop details were provided.' };
    const sowingDate = data.sowingDate;
    const harvestDate = data.expectedHarvestDate;
    if (sowingDate && harvestDate && harvestDate < sowingDate) {
        return { error: 'Expected harvest date must be on or after the sowing date.' };
    }
    return { data };
};

exports.getAllCrops = async (req, res) => {
    try {
        const crops = await prisma.crop.findMany({
            where: { farmerId: req.user.userId },
            include: { passports: true }
        });
        res.json(crops);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.createCrop = async (req, res) => {
    try {
        const parsed = parseCropData(req.body);
        if (parsed.error) return res.status(400).json({ message: parsed.error });
        const newCrop = await prisma.crop.create({
            data: {
                farmerId: req.user.userId,
                ...parsed.data
            }
        });
        res.status(201).json({ message: "Crop created", data: newCrop });
    } catch (error) {
        respondWithCropError(res, error, 'save');
    }
};

exports.getCropById = async (req, res) => {
    try {
        const { id } = req.params;
        const crop = await prisma.crop.findFirst({
            where: { id, farmerId: req.user.userId },
            include: { passports: true }
        });
        if (!crop) return res.status(404).json({ message: "Crop not found" });
        res.json(crop);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.updateCrop = async (req, res) => {
    try {
        const { id } = req.params;
        const crop = await prisma.crop.findFirst({ where: { id, farmerId: req.user.userId } });
        if (!crop) return res.status(404).json({ message: "Crop not found" });

        const parsed = parseCropData(req.body, true);
        if (parsed.error) return res.status(400).json({ message: parsed.error });
        const sowingDate = Object.prototype.hasOwnProperty.call(parsed.data, 'sowingDate') ? parsed.data.sowingDate : crop.sowingDate;
        const harvestDate = Object.prototype.hasOwnProperty.call(parsed.data, 'expectedHarvestDate') ? parsed.data.expectedHarvestDate : crop.expectedHarvestDate;
        if (sowingDate && harvestDate && harvestDate < sowingDate) {
            return res.status(400).json({ message: 'Expected harvest date must be on or after the sowing date.' });
        }

        const updated = await prisma.crop.update({
            where: { id },
            data: parsed.data
        });
        res.json({ message: "Crop updated", data: updated });
    } catch (error) {
        respondWithCropError(res, error, 'update');
    }
};

exports.deleteCrop = async (req, res) => {
    try {
        const { id } = req.params;
        const crop = await prisma.crop.findFirst({
            where: { id, farmerId: req.user.userId },
            include: { _count: { select: { passports: true, products: true } }, digitalTwin: { select: { id: true } } }
        });
        if (!crop) return res.status(404).json({ message: 'Crop not found.' });
        if (crop._count.passports || crop._count.products) {
            return res.status(409).json({ message: 'This crop is linked to a passport or marketplace product and cannot be deleted.' });
        }

        await prisma.$transaction(async (tx) => {
            if (crop.digitalTwin) {
                await tx.digitalTwinActivity.deleteMany({ where: { twinId: crop.digitalTwin.id } });
                await tx.digitalTwinProfile.delete({ where: { id: crop.digitalTwin.id } });
            }
            await tx.crop.delete({ where: { id } });
        });
        res.json({ message: 'Crop deleted.' });
    } catch (error) {
        respondWithCropError(res, error, 'delete');
    }
};
