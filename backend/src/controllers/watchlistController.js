const prisma = require('../config/db');

const productInclude = {
    farmer: { select: { id: true, name: true, farmerProfile: { select: { farmLocation: true, farmSize: true } } } },
    crop: { select: { id: true, cropName: true, variety: true, status: true, cultivationArea: true, soilType: true, irrigationMethod: true, expectedHarvestDate: true, actualHarvestDate: true, passports: { select: { blockchainStatus: true } } } }
};

exports.getWatchlist = async (req, res) => {
    try {
        const items = await prisma.watchlistItem.findMany({
            where: { buyerId: req.user.userId },
            include: { product: { include: productInclude } },
            orderBy: { createdAt: 'desc' }
        });
        res.json({ success: true, items });
    } catch (error) {
        console.error('Failed to fetch buyer watchlist:', error);
        res.status(500).json({ success: false, message: 'Failed to load your watchlist.' });
    }
};

exports.addToWatchlist = async (req, res) => {
    try {
        const { productId } = req.body;
        if (typeof productId !== 'string' || !productId.trim()) {
            return res.status(400).json({ success: false, message: 'A product is required.' });
        }
        const product = await prisma.product.findFirst({ where: { id: productId, status: 'AVAILABLE' }, select: { id: true } });
        if (!product) return res.status(404).json({ success: false, message: 'This listing is not available.' });

        const item = await prisma.watchlistItem.upsert({
            where: { buyerId_productId: { buyerId: req.user.userId, productId } },
            create: { buyerId: req.user.userId, productId },
            update: {},
            include: { product: { include: productInclude } }
        });
        res.status(200).json({ success: true, item });
    } catch (error) {
        console.error('Failed to save buyer watchlist item:', error);
        res.status(500).json({ success: false, message: 'Failed to save this listing to your watchlist.' });
    }
};

exports.removeFromWatchlist = async (req, res) => {
    try {
        const item = await prisma.watchlistItem.findFirst({
            where: { buyerId: req.user.userId, productId: req.params.productId },
            select: { id: true }
        });
        if (!item) return res.status(404).json({ success: false, message: 'Watchlist item not found.' });
        await prisma.watchlistItem.delete({ where: { id: item.id } });
        res.json({ success: true, message: 'Removed from watchlist.' });
    } catch (error) {
        console.error('Failed to remove buyer watchlist item:', error);
        res.status(500).json({ success: false, message: 'Failed to remove this listing from your watchlist.' });
    }
};
