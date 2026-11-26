export const cleanString = (value) => typeof value === 'string' ? value.trim() : value;

export const sanitizeProduct = (product) => product;

export const sanitizeProductsList = (products) => Array.isArray(products) ? products : [];