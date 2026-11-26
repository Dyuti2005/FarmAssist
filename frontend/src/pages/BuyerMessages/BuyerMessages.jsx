import React from 'react';
import { MessageSquare } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';

export default function BuyerMessages() {
    const { t } = useLanguage();

    return (
        <main style={{ paddingBottom: 40 }}>
            <header style={{ marginBottom: 24 }}>
                <h1 style={{ color: 'var(--color-green-deep)', fontSize: '2rem', fontWeight: 900, marginBottom: 8 }}>{t('side_messages') || 'Messages'}</h1>
            </header>
            <section style={{ maxWidth: 680, margin: '48px auto', padding: '36px 24px', textAlign: 'center', background: '#fff', border: '1px solid var(--color-green-very-light)', borderRadius: 18 }}>
                <MessageSquare size={34} color="var(--color-green-primary)" />
                <h2 style={{ color: 'var(--color-green-deep)' }}>{t('messages_not_available') || 'Buyer-farmer messaging is not available yet.'}</h2>
                <p style={{ color: 'var(--color-green-dark)', lineHeight: 1.6 }}>{t('messages_not_available_desc') || 'Conversations are not currently connected to a buyer-farmer messaging service.'}</p>
                <Link to="/buyer/marketplace" style={{ color: 'var(--color-green-deep)', fontWeight: 800 }}>{t('explore_marketplace') || 'Browse Marketplace'}</Link>
            </section>
        </main>
    );
}