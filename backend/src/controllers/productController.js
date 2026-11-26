const prisma = require('../config/db');

// Get farmer's own products
exports.getMyProducts = async (req, res) => {
    try {
        const userId = req.user.userId;
        const products = await prisma.product.findMany({
            where: { farmerId: userId },
            include: { crop: { select: { id: true, cropName: true, variety: true, status: true, cultivationArea: true } } },
            orderBy: { createdAt: 'desc' }
        });
        res.json({ success: true, products });
    } catch (e) {
        console.error("Failed to fetch my products:", e);
        res.status(500).json({ success: false, message: "Internal server error" });
    }
};

// Create a new product listing
exports.createProduct = async (req, res) => {
    try {
        const farmerId = req.user.userId;
        const { cropId, productName, quantity, price } = req.body;
        // Only 'kg' and 'tonnes' are accepted. 'quintal' is no longer supported.
        const unit = (req.body.unit || 'kg').toLowerCase();
        const ALLOWED_UNITS = ['kg', 'tonnes'];

        if (typeof productName !== 'string' || !productName.trim() || quantity === undefined || price === undefined) {
            return res.status(400).json({ success: false, message: "Missing required fields" });
        }
        if (!ALLOWED_UNITS.includes(unit)) {
            return res.status(400).json({ success: false, message: `Invalid unit '${unit}'. Allowed values: kg, tonnes.` });
        }

        const qtyNum = parseFloat(quantity);
        const priceNum = parseFloat(price);

        if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
            return res.status(400).json({ success: false, message: "Invalid quantity. Must be a positive number (in kg)." });
        }
        if (!Number.isFinite(priceNum) || priceNum <= 0) {
            return res.status(400).json({ success: false, message: "Invalid price. Must be a non-negative number (₹ per kg)." });
        }

        // Validate if cropId is provided, the crop actually belongs to the farmer
        if (cropId) {
            const crop = await prisma.crop.findFirst({ where: { id: cropId, farmerId } });
            if (!crop) return res.status(403).json({ success: false, message: "Crop does not belong to you or does not exist." });
        }

        const productData = {
            farmer: { connect: { id: farmerId } },
            productName: productName.trim(),
            quantity: qtyNum,
            price: priceNum,
            unit,
            status: 'AVAILABLE'
        };

        if (cropId) {
            productData.crop = { connect: { id: cropId } };
        }

        const product = await prisma.product.create({
            data: productData
        });

        res.status(201).json({ success: true, product });
    } catch (e) {
        console.error("Failed to create product:", e);
        res.status(500).json({ success: false, message: "Internal server error" });
    }
};

// Update an existing product listing
exports.updateProduct = async (req, res) => {
    try {
        const farmerId = req.user.userId;
        const { id } = req.params;
        const { productName, quantity, price, unit, status, cropId } = req.body;

        const product = await prisma.product.findFirst({ where: { id, farmerId } });
        if (!product) return res.status(404).json({ success: false, message: "Product not found or unauthorized" });

        const updateData = {};
        if (productName !== undefined) {
            if (typeof productName !== 'string' || !productName.trim()) return res.status(400).json({ success: false, message: 'Product name is required.' });
            updateData.productName = productName.trim();
        }

        if (cropId !== undefined) {
            if (cropId === null || cropId === '') {
                updateData.crop = { disconnect: true };
            } else {
                const crop = await prisma.crop.findFirst({ where: { id: cropId, farmerId } });
                if (!crop) return res.status(400).json({ success: false, message: 'Select one of your own crops.' });
                updateData.crop = { connect: { id: cropId } };
            }
        }

        if (unit !== undefined) {
            const ALLOWED_UNITS = ['kg', 'tonnes'];
            const normalizedUnit = unit.toLowerCase();
            if (!ALLOWED_UNITS.includes(normalizedUnit)) {
                return res.status(400).json({ success: false, message: `Invalid unit '${unit}'. Allowed values: kg, tonnes.` });
            }
            updateData.unit = normalizedUnit;
        }

        if (quantity !== undefined) {
            const qtyNum = parseFloat(quantity);
            if (!Number.isFinite(qtyNum) || qtyNum < 0) return res.status(400).json({ success: false, message: "Invalid quantity" });
            updateData.quantity = qtyNum;
        }

        if (price !== undefined) {
            const priceNum = parseFloat(price);
            if (!Number.isFinite(priceNum) || priceNum <= 0) return res.status(400).json({ success: false, message: "Invalid price" });
            updateData.price = priceNum;
        }

        if (status !== undefined) {
            const allowedStatuses = ['AVAILABLE', 'UNAVAILABLE', 'SOLD'];
            if (!allowedStatuses.includes(status)) return res.status(400).json({ success: false, message: "Invalid status value" });
            updateData.status = status;
        }

        const updated = await prisma.product.update({
            where: { id },
            data: updateData
        });

        res.json({ success: true, product: updated });
    } catch (e) {
        console.error("Failed to update product:", e);
        res.status(500).json({ success: false, message: "Internal server error" });
    }
};

// Delete a product listing
exports.deleteProduct = async (req, res) => {
    try {
        const farmerId = req.user.userId;
        const { id } = req.params;

        const product = await prisma.product.findFirst({ where: { id, farmerId } });
        if (!product) return res.status(404).json({ success: false, message: "Product not found or unauthorized" });

        const [cartReferences, orderReferences, watchlistReferences] = await Promise.all([
            prisma.cartItem.count({ where: { productId: id } }),
            prisma.orderItem.count({ where: { productId: id } }),
            prisma.watchlistItem.count({ where: { productId: id } })
        ]);
        if (cartReferences || orderReferences || watchlistReferences) {
            return res.status(409).json({ success: false, message: 'This listing is linked to a cart, order, or buyer watchlist. Mark it unavailable instead to preserve those records.' });
        }

        await prisma.product.delete({ where: { id } });

        res.json({ success: true, message: "Product deleted successfully" });
    } catch (e) {
        console.error("Failed to delete product:", e);
        res.status(500).json({ success: false, message: "Internal server error" });
    }
};
