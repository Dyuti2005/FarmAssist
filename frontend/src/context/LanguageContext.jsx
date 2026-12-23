import React, { createContext, useState, useContext, useEffect } from 'react';
import { translations } from '../constants/translations';
import {
    formatCurrency as formatCurrencyForLanguage,
    formatDate as formatDateForLanguage,
    formatDateTime as formatDateTimeForLanguage,
    formatLocalizedDigits,
    formatLocalizedMetric as formatLocalizedMetricForLanguage,
    formatNumber as formatNumberForLanguage
} from '../utils/i18nHelpers';

const SUPPORTED_LANGUAGES = ['en', 'kn', 'hi'];
const normalizeLang = (value) => (SUPPORTED_LANGUAGES.includes(value) ? value : 'en');

const LanguageContext = createContext();

export const LanguageProvider = ({ children }) => {
    const [lang, setLang] = useState(() => {
        return normalizeLang(localStorage.getItem('farmchain_language'));
    });

    useEffect(() => {
        document.documentElement.lang = lang;
    }, [lang]);

    const handleSetLang = (newLang) => {
        const safeLang = normalizeLang(newLang);
        localStorage.setItem('farmchain_language', safeLang);
        setLang(safeLang);
    };

    const t = (key) => {
        if (translations[lang] && translations[lang][key]) {
            return formatLocalizedDigits(translations[lang][key], lang);
        }
        return undefined; // return undefined so `t('x') || 'English'` works instead of returning 'x'
    };

    const formatNumber = (value, options) => formatNumberForLanguage(value, lang, options);
    const formatCurrency = (value, options) => formatCurrencyForLanguage(value, lang, options);
    const formatDate = (value, options) => formatDateForLanguage(value, lang, options);
    const formatDateTime = (value, options) => formatDateTimeForLanguage(value, lang, options);
    const formatDigits = (value) => formatLocalizedDigits(value, lang);
    const formatMetric = (value) => formatLocalizedMetricForLanguage(value, lang);

    return (
        <LanguageContext.Provider value={{ lang, setLang: handleSetLang, t, formatNumber, formatCurrency, formatDate, formatDateTime, formatDigits, formatMetric }}>
            {children}
        </LanguageContext.Provider>
    );
};

export const useLanguage = () => useContext(LanguageContext);
