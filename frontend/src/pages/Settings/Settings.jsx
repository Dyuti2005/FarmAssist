import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';

const Placeholder = ({ title }) => {
    const { t } = useLanguage();
    return (
        <div style={{ padding: '0 24px 24px', minHeight: '100vh', backgroundColor: 'var(--color-bg-lightest)' }}>
            <Link to="/dashboard" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: 'var(--color-green-dark)', textDecoration: 'none', marginBottom: '24px', fontWeight: 600 }}>
                <ArrowLeft size={20} /> {t('back')}
            </Link>
            <div style={{ backgroundColor: 'var(--color-white)', padding: '32px', borderRadius: '16px', boxShadow: '0 4px 12px rgba(0,0,0,0.03)', textAlign: 'center', border: '1px solid var(--color-green-very-light)' }}>
                <h1 style={{ color: 'var(--color-green-deep)', marginBottom: '8px' }}>{title}</h1>
                <p style={{ color: 'var(--color-green-medium)' }}>{t('coming_soon_placeholder')}</p>
            </div>
        </div>
    );
};

export default function Settings() {
    const { t } = useLanguage();
    return <Placeholder title={t('settings_placeholder_title')} />;
}
