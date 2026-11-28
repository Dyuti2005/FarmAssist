export const buyerDashboardSampleOrders = [
    {
        id: 'FC-ORD-1024',
        displayId: 'FC-ORD-1024',
        status: 'CONFIRMED',
        date: '2026-11-20',
        previewName: 'Wheat',
        itemCount: 1,
        totalAmount: 16000,
        items: [{ productName: 'Wheat', quantity: 500, unit: 'kg', priceAtOrder: 32, subtotal: 16000 }],
        isSample: true
    },
    {
        id: 'FC-ORD-1025',
        displayId: 'FC-ORD-1025',
        status: 'PROCESSING',
        date: '2026-11-22',
        previewName: 'Tomato',
        itemCount: 1,
        totalAmount: 12000,
        items: [{ productName: 'Tomato', quantity: 300, unit: 'kg', priceAtOrder: 40, subtotal: 12000 }],
        isSample: true
    },
    {
        id: 'FC-ORD-1026',
        displayId: 'FC-ORD-1026',
        status: 'PENDING',
        date: '2026-11-25',
        previewName: 'Rice',
        itemCount: 1,
        totalAmount: 27000,
        items: [{ productName: 'Rice', quantity: 450, unit: 'kg', priceAtOrder: 60, subtotal: 27000 }],
        isSample: true
    }
];

export const buyerDashboardSampleWatchlist = [
    {
        productId: 'demo-watchlist-wheat',
        isSample: true,
        product: {
            id: 'demo-watchlist-wheat',
            productName: 'Wheat',
            price: 36,
            unit: 'kg',
            quantity: 800,
            status: 'AVAILABLE',
            farmer: { name: 'Ravi Kumar', farmerProfile: { farmLocation: 'Mandya, Karnataka' } },
            crop: { variety: 'Khapli' }
        }
    },
    {
        productId: 'demo-watchlist-tomato',
        isSample: true,
        product: {
            id: 'demo-watchlist-tomato',
            productName: 'Tomato',
            price: 28,
            unit: 'kg',
            quantity: 450,
            status: 'AVAILABLE',
            farmer: { name: 'Priya Sharma', farmerProfile: { farmLocation: 'Nashik, Maharashtra' } },
            crop: { variety: 'Hybrid' }
        }
    },
    {
        productId: 'demo-watchlist-rice',
        isSample: true,
        product: {
            id: 'demo-watchlist-rice',
            productName: 'Rice',
            price: 42,
            unit: 'kg',
            quantity: 600,
            status: 'AVAILABLE',
            farmer: { name: 'Mahesh Reddy', farmerProfile: { farmLocation: 'Kurnool, Andhra Pradesh' } },
            crop: { variety: 'Sona Masuri' }
        }
    }
];

export const buyerDashboardSampleSpent = buyerDashboardSampleOrders.reduce(
    (total, order) => total + order.totalAmount,
    0
);
