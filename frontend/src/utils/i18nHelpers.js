export function getDateLocale(lang) {
    if (lang === 'kn') return 'kn-IN';
    if (lang === 'hi') return 'hi-IN';
    return 'en-IN';
}

export function translateUnit(unit, t) {
    if (!unit) return '';
    const norm = String(unit).trim().toLowerCase();
    if (norm === 'kg') return t('unit_kg') || 'kg';
    if (norm === 'tonnes' || norm === 'tonne' || norm === 't') return t('unit_tonnes') || 'tonnes';
    return t(norm) || unit;
}

export function translateCategory(category, t) {
    if (!category) return '-';
    const key = `cat_${String(category).toLowerCase().replace(/ & /g, '_').replace(/ /g, '_')}`;
    return t(key) || category;
}

export function translateStatus(status, t) {
    if (!status) return '';
    const norm = String(status).trim().toLowerCase().replace(/ /g, '_');
    return t(`status_${norm}`) || status;
}
