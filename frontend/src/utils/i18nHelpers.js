export function getDateLocale(lang) {
    if (lang === 'kn') return 'kn-IN-u-nu-knda';
    if (lang === 'hi') return 'hi-IN-u-nu-deva';
    return 'en-IN';
}

export function getNumberLocale(lang) {
    if (lang === 'kn') return 'en-IN-u-nu-knda';
    if (lang === 'hi') return 'hi-IN-u-nu-deva';
    return 'en-IN';
}

const normalizeNumeralDigits = (value) => String(value)
    .replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x0966))
    .replace(/[೦-೯]/g, (digit) => String(digit.charCodeAt(0) - 0x0CE6));

export function formatLocalizedDigits(value, lang) {
    const digits = lang === 'kn'
        ? ['೦', '೧', '೨', '೩', '೪', '೫', '೬', '೭', '೮', '೯']
        : lang === 'hi'
            ? ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९']
            : null;

    if (value == null) return '';
    const normalized = normalizeNumeralDigits(value);
    if (!digits) return normalized;
    return normalized.replace(/\d/g, (digit) => digits[Number(digit)]);
}

export function formatLocalizedMetric(value, lang) {
    if (typeof value === 'number') return formatNumber(value, lang);
    if (value == null) return '';

    return normalizeNumeralDigits(value).replace(/-?\d[\d,]*(?:\.\d+)?/g, (token) => {
        const number = Number(token.replace(/,/g, ''));
        if (!Number.isFinite(number)) return token;
        const fractionDigits = Math.min(token.split('.')[1]?.length || 0, 20);
        return formatNumber(number, lang, {
            minimumFractionDigits: fractionDigits,
            maximumFractionDigits: Math.max(fractionDigits, 3)
        });
    });
}

export function formatNumber(value, lang, options = {}) {
    if (value == null || value === '') return '';
    const number = Number(value);
    if (!Number.isFinite(number)) return String(value);
    return new Intl.NumberFormat(getNumberLocale(lang), options).format(number);
}

export function formatCurrency(value, lang, options = {}) {
    if (value == null || value === '') return '';
    return `₹${formatNumber(value, lang, options)}`;
}

export function formatDate(value, lang, options = { day: 'numeric', month: 'short', year: 'numeric' }) {
    if (value == null || value === '') return '—';
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleDateString(getDateLocale(lang), options);
}

export function formatDateTime(value, lang, options) {
    if (value == null || value === '') return '—';
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleString(getDateLocale(lang), options);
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
