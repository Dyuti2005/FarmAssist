import React from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import BottomNav from '../components/common/BottomNav';
import { useLanguage } from '../context/LanguageContext';
import { NavLink } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { clearAuthSession } from '../services/firebaseAuth.js';

export default function MainLayout({ children }) {
    const { lang, setLang, t } = useLanguage();
    const navigate = useNavigate();

    const handleLogout = async () => {
        await clearAuthSession();
        navigate('/role-selection', { replace: true });
    };

    const getNavItems = () => [
        { name: t('home_nav') || 'Home', path: '/dashboard' },
        { name: t('my_crops') || 'My Crops', path: '/my-crops' },
        { name: t('crop_passport_title') || 'Crop Passport', path: '/crop-passport' },
        { name: t('ai_assist_nav') || 'AI Assist', path: '/assistant' },
        { name: t('profile_nav') || 'Profile', path: '/profile' }
    ];

    const navItems = getNavItems();

    return (
        <div className="main-layout-container" style={{ minHeight: '100vh', backgroundColor: 'var(--color-bg-lightest)' }}>
            <style>
                {`
                .main-layout-container { padding-top: 80px; padding-bottom: 70px; }
                .desktop-nav {
                    display: flex;
                    position: fixed;
                    top: 0; left: 0; right: 0;
                    height: 64px;
                    background-color: var(--color-white);
                    box-shadow: 0 2px 10px rgba(0,0,0,0.05);
                    z-index: 99;
                    align-items: center;
                    padding: 0 12px;
                    justify-content: space-between;
                    gap: 8px;
                }
                .desktop-nav-brand {
                    color: var(--color-green-deep);
                    font-size: clamp(0.75rem, 3.8vw, 1.4rem);
                    font-weight: 900;
                    white-space: nowrap;
                    flex-shrink: 0;
                }
                .desktop-nav-links { display: none; }
                .desktop-nav-link { font-size: 1rem; }
                .desktop-nav-controls {
                    display: flex;
                    align-items: center;
                    gap: 8px;
                    flex-shrink: 0;
                }
                .desktop-nav-language {
                    background-color: var(--color-green-very-light);
                    border-radius: 24px;
                    display: flex;
                    overflow: hidden;
                    padding: 4px;
                    box-shadow: 0 2px 8px rgba(0,0,0,0.05);
                }
                .desktop-nav-language button {
                    padding: 6px clamp(3px, 1vw, 12px);
                    font-size: clamp(0.65rem, 2vw, 0.85rem);
                    white-space: nowrap;
                }
                .desktop-nav-logout {
                    display: flex;
                    align-items: center;
                    gap: 6px;
                    padding: 8px 12px;
                    border: 1px solid var(--color-green-very-light);
                    border-radius: 20px;
                    background-color: var(--color-white);
                    color: var(--color-green-dark);
                    font-size: 0.85rem;
                    font-weight: 700;
                    cursor: pointer;
                    white-space: nowrap;
                }
                @media (max-width: 420px) {
                    .desktop-nav { padding: 0 8px; gap: 4px; }
                    .desktop-nav-brand { font-size: 0.85rem; }
                    .desktop-nav-controls { gap: 4px; }
                    .desktop-nav-language button { padding: 4px 3px; font-size: 0.65rem; }
                    .desktop-nav-logout { gap: 4px; padding: 6px 7px; font-size: 0.72rem; }
                }
                @media (min-width: 768px) and (max-width: 1023px) {
                    .desktop-nav { padding: 0 12px; gap: 4px; }
                    .desktop-nav-brand { font-size: 1.1rem; }
                    .desktop-nav-links { gap: 8px; }
                    .desktop-nav-link { font-size: 0.75rem; }
                    .desktop-nav-controls { gap: 4px; }
                    .desktop-nav-language button { padding: 4px; font-size: 0.72rem; }
                    .desktop-nav-logout { gap: 4px; padding: 6px 8px; font-size: 0.75rem; }
                }
                @media (min-width: 768px) {
                    .main-layout-container { padding-bottom: 24px; }
                    .desktop-nav {
                        height: 70px;
                        padding: 0 24px;
                    }
                    .desktop-nav-links {
                        display: flex;
                        gap: 32px;
                    }
                }
                `}
            </style>

            <div className="desktop-nav">
                <div className="desktop-nav-brand">FarmChain Assist</div>
                <div className="desktop-nav-links">
                    {navItems.map(item => (
                        <NavLink
                            key={item.path}
                            to={item.path}
                            className="desktop-nav-link"
                            style={({ isActive }) => ({
                                textDecoration: 'none',
                                color: isActive ? 'var(--color-green-primary)' : 'var(--color-green-dark)',
                                fontWeight: isActive ? 800 : 600,
                                borderBottom: isActive ? '3px solid var(--color-green-primary)' : '3px solid transparent',
                                padding: '22px 0'
                            })}
                        >
                            {item.name}
                        </NavLink>
                    ))}
                </div>
                <div className="desktop-nav-controls">
                    <div className="desktop-nav-language">
                        {[{ id: 'en', label: 'English' }, { id: 'kn', label: 'ಕನ್ನಡ' }, { id: 'hi', label: 'हिन्दी' }].map(l => (
                            <button
                                key={l.id}
                                onClick={() => setLang(l.id)}
                                type="button"
                                style={{ borderRadius: '20px', backgroundColor: lang === l.id ? 'var(--color-white)' : 'transparent', color: lang === l.id ? 'var(--color-green-deep)' : 'var(--color-green-dark)', fontWeight: lang === l.id ? 700 : 500, border: 'none', cursor: 'pointer', boxShadow: lang === l.id ? '0 1px 4px rgba(0,0,0,0.05)' : 'none' }}>
                                {l.label}
                            </button>
                        ))}
                    </div>
                    <button type="button" onClick={handleLogout} className="desktop-nav-logout">
                        <LogOut size={16} /> {t('pr_logout') || 'Log Out'}
                    </button>
                </div>
            </div>

            <div className="farmer-page-wrapper" style={{ paddingTop: '12px', flex: 1, display: 'flex', flexDirection: 'column' }}>
                {children || <Outlet />}
            </div>

            <BottomNav />
        </div>
    );
}
