import React, { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout';
import ProtectedRoute, { getAuthenticatedRole } from '../components/common/ProtectedRoute';
import BuyerLayout from '../layouts/BuyerLayout';
import { useLanguage } from '../context/LanguageContext';

const Welcome = lazy(() => import('../pages/Welcome/Welcome'));
const Auth = lazy(() => import('../pages/Auth/Auth'));
const Dashboard = lazy(() => import('../pages/Dashboard/Dashboard'));
const Onboarding = lazy(() => import('../pages/Onboarding/Onboarding'));
const DigitalTwin = lazy(() => import('../pages/DigitalTwin/DigitalTwin'));
const Marketplace = lazy(() => import('../pages/Marketplace/Marketplace'));
const Buy = lazy(() => import('../pages/Buy/Buy'));
const Sell = lazy(() => import('../pages/Sell/Sell'));
const CropPassport = lazy(() => import('../pages/CropPassport/CropPassport'));
const MyCrops = lazy(() => import('../pages/MyCrops/MyCrops'));
const FarmerProfile = lazy(() => import('../pages/FarmerProfile/FarmerProfile'));
const Settings = lazy(() => import('../pages/Settings/Settings'));
const Assistant = lazy(() => import('../pages/Assistant/Assistant'));
const RoleSelection = lazy(() => import('../pages/RoleSelection/RoleSelection'));
const FarmerOrders = lazy(() => import('../pages/FarmerOrders/FarmerOrders'));
const BuyerDashboard = lazy(() => import('../pages/BuyerDashboard/BuyerDashboard'));
const BuyerProfile = lazy(() => import('../pages/BuyerProfile/BuyerProfile'));
const BuyerMarketplace = lazy(() => import('../pages/BuyerMarketplace/BuyerMarketplace'));
const BuyerOrders = lazy(() => import('../pages/BuyerOrders/BuyerOrders'));
const BuyerContracts = lazy(() => import('../pages/BuyerContracts/BuyerContracts'));
const BuyerWatchlist = lazy(() => import('../pages/BuyerWatchlist/BuyerWatchlist'));
const BuyerMessages = lazy(() => import('../pages/BuyerMessages/BuyerMessages'));
const BuyerPayments = lazy(() => import('../pages/BuyerPayments/BuyerPayments'));
const BuyerReports = lazy(() => import('../pages/BuyerReports/BuyerReports'));
const BuyerSettings = lazy(() => import('../pages/BuyerSettings/BuyerSettings'));
const BuyerProductDetails = lazy(() => import('../pages/BuyerProductDetails/BuyerProductDetails'));
const BuyerCart = lazy(() => import('../pages/BuyerCart/BuyerCart'));
const BuyerOrderDetails = lazy(() => import('../pages/BuyerOrderDetails/BuyerOrderDetails'));

function RouteLoadingFallback() {
    const { t } = useLanguage();
    const loadingLabel = t('loading_dashboard') || 'Loading page...';
    return (
        <div className="farmer-loading-skeleton" role="status" aria-label={loadingLabel}>
            <div className="skeleton-heading" />
            <div className="skeleton-summary-grid"><div className="skeleton-card" /><div className="skeleton-card" /></div>
            <div className="skeleton-panel" />
            <span className="visually-hidden">{loadingLabel}</span>
        </div>
    );
}

const MarketplaceDispatcher = () => {
    const role = getAuthenticatedRole();
    if (role === 'buyer') return <BuyerLayout><BuyerMarketplace /></BuyerLayout>;
    return <MainLayout><Marketplace /></MainLayout>;
};

const SettingsDispatcher = () => {
    const role = getAuthenticatedRole();
    if (role === 'buyer') return <BuyerLayout><BuyerSettings /></BuyerLayout>;
    return <MainLayout><Settings /></MainLayout>;
};

export default function App() {
    return (
        <Router>
            <Suspense fallback={<RouteLoadingFallback />}>
            <Routes>
                <Route path="/" element={<Navigate to="/welcome" replace />} />
                <Route path="/welcome" element={<Welcome />} />
                <Route path="/role-selection" element={<RoleSelection />} />
                <Route path="/login" element={<Auth defaultView="login" />} />
                <Route path="/register" element={<Auth defaultView="register" />} />
                <Route path="/onboarding" element={<Onboarding />} />

                <Route path="/marketplace" element={<ProtectedRoute><MarketplaceDispatcher /></ProtectedRoute>} />
                <Route path="/settings" element={<ProtectedRoute><SettingsDispatcher /></ProtectedRoute>} />

                <Route element={<ProtectedRoute role="buyer"><BuyerLayout /></ProtectedRoute>}>
                    <Route path="/buyer/marketplace" element={<BuyerMarketplace />} />
                    <Route path="/buyer-dashboard" element={<BuyerDashboard />} />
                    <Route path="/buyer-profile" element={<BuyerProfile />} />
                    <Route path="/buyer/marketplace/:id" element={<BuyerProductDetails />} />
                    <Route path="/cart" element={<BuyerCart />} />
                    <Route path="/orders" element={<BuyerOrders />} />
                    <Route path="/buyer/orders/:id" element={<BuyerOrderDetails />} />
                    <Route path="/contracts" element={<BuyerContracts />} />
                    <Route path="/watchlist" element={<BuyerWatchlist />} />
                    <Route path="/messages" element={<BuyerMessages />} />
                    <Route path="/payments" element={<BuyerPayments />} />
                    <Route path="/reports" element={<BuyerReports />} />
                </Route>

                <Route element={<ProtectedRoute role="farmer"><MainLayout /></ProtectedRoute>}>
                    <Route path="/dashboard" element={<Dashboard />} />
                    <Route path="/digital-twin" element={<DigitalTwin />} />
                    <Route path="/buy" element={<Buy />} />
                    <Route path="/sell" element={<Sell />} />
                    <Route path="/farmer-orders" element={<FarmerOrders />} />
                    <Route path="/crop-passport" element={<CropPassport />} />
                    <Route path="/my-crops" element={<MyCrops />} />
                    <Route path="/profile" element={<FarmerProfile />} />
                    <Route path="/assistant" element={<Assistant />} />
                </Route>

                <Route path="*" element={<Navigate to="/welcome" replace />} />
            </Routes>
            </Suspense>
        </Router>
    );
}
