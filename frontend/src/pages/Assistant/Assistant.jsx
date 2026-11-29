import React from 'react';
import { useLanguage } from '../../context/LanguageContext';
import AiChatWorkspace from '../../components/common/AiChatWorkspace';

export default function Assistant() {
    const { t } = useLanguage();

    return (
        <AiChatWorkspace
            backTo="/dashboard"
            backLabel={t('back_to_dashboard') || 'Back to Dashboard'}
            title={t('ai_assistant_title') || 'Farm AI Assistant'}
            subtitle={t('ai_assistant_subtitle') || 'Get instant, expert farming advice strictly tailored to your soil, crops, and local weather.'}
            howItWorksTitle={t('how_it_works') || 'How it works'}
            howItWorksDesc={t('how_it_works_desc') || 'Your AI analyzes your digital twin data, weather patterns, and crop passport. Ask any question to get hyper-localized recommendations immediately.'}
            defaultChatTitle={t('general_farm_chat') || 'General Farm Chat'}
            newChatTitlePrefix={t('recent_chats') || 'Recent Chats'}
            initialGreeting={t('assistant_initial') || "Hello! I'm your Farm AI Assistant. I have reviewed your farm's digital twin. How can I help you today?"}
            suggestedQuestions={[
                t('suggested_q1') || 'What is the pest risk today?',
                t('suggested_q2') || 'How much water does my field need?',
                t('suggested_q3') || 'Are there any government schemes for wheat?'
            ]}
            thinkingText={t('thinking_about_farm') || 'Thinking about your farm...'}
            placeholder={t('ask_assistant_placeholder') || 'Ask your farm assistant...'}
        />
    );
}
