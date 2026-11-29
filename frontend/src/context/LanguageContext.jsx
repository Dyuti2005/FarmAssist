import React, { createContext, useState, useContext, useEffect } from 'react';
import { translations } from '../constants/translations';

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
            return translations[lang][key];
        }
        return undefined; // return undefined so `t('x') || 'English'` works instead of returning 'x'
    };

    return (
        <LanguageContext.Provider value={{ lang, setLang: handleSetLang, t }}>
            {children}
        </LanguageContext.Provider>
    );
};

export const useLanguage = () => useContext(LanguageContext);
