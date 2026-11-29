import React from 'react';
import { useLanguage } from '../../context/LanguageContext';
import AiChatWorkspace from '../../components/common/AiChatWorkspace';

export default function BuyerMessages() {
    const { t } = useLanguage();

    return (
        <AiChatWorkspace
            backTo="/buyer-dashboard"
            backLabel={t('back_to_dashboard') || 'Back to Dashboard'}
            title={t('buyer_ai_title') || 'Buyer AI Assistant'}
            subtitle={t('buyer_ai_subtitle') || 'Ask about available produce, crop prices, farmer locations, your cart, and orders.'}
            howItWorksTitle={t('how_it_works') || 'How it works'}
            howItWorksDesc={t('buyer_how_it_works_desc') || 'Your assistant checks live marketplace listings, farmer locations, your shopping cart, and order records to give accurate answers.'}
            defaultChatTitle={t('buyer_general_chat') || 'Buyer Assistant Chat'}
            newChatTitlePrefix={t('recent_chats') || 'Recent Chats'}
            initialGreeting={t('buyer_assistant_initial') || 'Hello! I am your FarmChain Buyer Assistant. Ask me about available crops, prices, farmer locations, your cart, or your orders.'}
            suggestedQuestions={[
                t('buyer_suggested_q1') || 'What produce is currently available and at what prices?',
                t('buyer_suggested_q2') || 'What is in my cart right now?',
                t('buyer_suggested_q3') || 'What is the status of my recent orders?'
            ]}
            thinkingText={t('buyer_thinking') || 'Checking marketplace & order data...'}
            placeholder={t('buyer_ask_placeholder') || 'Ask about produce, prices, cart, or orders...'}
            embedded
        />
    );
}
