const prisma = require('../config/db');
const { generateInsights } = require('../services/farmIntelligenceEngine');

exports.getInsights = async (req, res) => {
    try {
        const { cropId } = req.params;
        const userId = req.user.userId;

        // Verify crop and ownership securely
        const crop = await prisma.crop.findUnique({
            where: { id: cropId }
        });

        if (!crop) return res.status(404).json({ message: "Crop not found" });
        if (crop.farmerId !== userId) return res.status(403).json({ message: "Unauthorized access" });

        // Get Digital Twin profile
        const twin = await prisma.digitalTwinProfile.findUnique({
            where: { cropId },
            include: { activities: { orderBy: { date: 'desc' }, take: 5 } }
        });

        if (!twin) {
            return res.json({ success: true, insights: [{ type: 'info', message: 'Insufficient twin data to generate specific farm intelligence insights.' }] });
        }

        // Get farmer profile for location
        const profile = await prisma.farmerProfile.findUnique({
            where: { userId }
        });

        // Pull Weather silently via internal logic (to avoid loopback networking complexity)
        let weatherData = null;
        if (profile && profile.farmLocation) {
            try {
                const geoRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(profile.farmLocation)}&count=1&language=en&format=json`);
                const geoData = await geoRes.json();
                if (geoData.results && geoData.results.length > 0) {
                    const lat = geoData.results[0].latitude;
                    const lon = geoData.results[0].longitude;

                    const wRes = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,precipitation,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto`);
                    const wxData = await wRes.json();

                    const wxCodeMap = {
                        0: "Clear", 1: "Mainly Clear", 2: "Partly Cloudy", 3: "Overcast",
                        45: "Fog", 48: "Depositing Rime Fog", 51: "Light Drizzle", 53: "Moderate Drizzle", 55: "Dense Drizzle",
                        61: "Slight Rain", 63: "Moderate Rain", 65: "Heavy Rain", 80: "Slight Rain Showers", 81: "Moderate Rain Showers", 82: "Violent Rain Showers", 95: "Thunderstorm"
                    };
                    const getDesc = (code) => wxCodeMap[code] || "Variable";

                    weatherData = {
                        current: {
                            temperature: wxData.current.temperature_2m == null ? null : `${Math.round(wxData.current.temperature_2m)}°C`,
                            humidity: wxData.current.relative_humidity_2m == null ? null : `${Math.round(wxData.current.relative_humidity_2m)}%`,
                            rainfall: wxData.current.precipitation == null ? null : `${Number(wxData.current.precipitation).toFixed(1)} mm`,
                            description: getDesc(wxData.current.weather_code)
                        },
                        forecast: []
                    };

                    for (let i = 0; i < 5; i++) {
                        const date = new Date(wxData.daily.time[i]);
                        const dayName = i === 0 ? 'Today' : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][date.getDay()];
                        const temperature = Math.round((wxData.daily.temperature_2m_max[i] + wxData.daily.temperature_2m_min[i]) / 2);
                        weatherData.forecast.push({
                            day: dayName,
                            temperature: `${temperature}°C`,
                            description: getDesc(wxData.daily.weather_code[i])
                        });
                    }
                }
            } catch (e) {
                console.error("Internal weather fetch for intelligence failed:", e);
                // Proceed without weather data
            }
        }

        // Generate deterministic insights
        // Only use submitted crop details and fetched weather here; older twin rows may contain generated demo sensor values.
        const insights = generateInsights({ activities: [] }, weatherData, crop);

        res.json({ success: true, insights, weather: weatherData });
    } catch (error) {
        console.error("Intelligence engine error:", error);
        res.status(500).json({ message: "Internal server error generating insights." });
    }
};
