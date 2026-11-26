const prisma = require('../config/db');

exports.getDigitalTwinByCropId = async (req, res) => {
    try {
        const { cropId } = req.params;

        // Verify crop ownership securely
        const crop = await prisma.crop.findFirst({
            where: { id: cropId, farmerId: req.user.userId }
        });

        if (!crop) return res.status(404).json({ message: "Crop not found" });

        // Get or initialize Digital Twin profile
        let twin = await prisma.digitalTwinProfile.findUnique({
            where: { cropId }
        });

        if (!twin) {
            twin = await prisma.digitalTwinProfile.create({
                data: {
                    cropId,
                    farmStatus: crop.status,
                    twinStatus: "Active"
                }
            });
        }

        res.json(twin);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};
