// Type checks also keep MongoDB operators such as {"$ne": ""} out of queries.
const isText = (v, min, max) => typeof v === 'string' && v.trim().length >= min && v.length <= max;
const isEmail = (v) => typeof v === 'string' && v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

module.exports = { isText, isEmail };
