/**
 * Internal SKU policy — never use competitor / website SKUs.
 * Format: {categoryCode}-{6 random alnum}, e.g. SHIR-A3K9P2
 */

const INTERNAL_SKU = {};

INTERNAL_SKU.PATTERN = /^[A-Z0-9]{2,4}-[A-Z0-9]{6}$/;

INTERNAL_SKU.isInternalSku = function isInternalSku(value) {
  const s = String(value || '').trim().toUpperCase();
  if (!s) return false;
  return INTERNAL_SKU.PATTERN.test(s);
};

INTERNAL_SKU.categoryCode = function categoryCode(category) {
  const raw = String(category || '').trim();
  if (!raw) return 'GEN';
  const words = raw
    .split(/[\s>|/,\-\u2013]+/)
    .map((w) => w.replace(/[^a-zA-Z]/g, ''))
    .filter((w) => w.length > 0);
  if (words.length === 0) return 'GEN';
  if (words.length >= 2) {
    const code = (words[0].slice(0, 2) + words[words.length - 1].slice(0, 2)).toUpperCase();
    return code || 'GEN';
  }
  return words[0].slice(0, 4).toUpperCase() || 'GEN';
};

INTERNAL_SKU.randomSkuSuffix = function randomSkuSuffix(length = 6) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < length; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
};

INTERNAL_SKU.generateSku = function generateSku(category) {
  const prefix = INTERNAL_SKU.categoryCode(category).slice(0, 4);
  return `${prefix}-${INTERNAL_SKU.randomSkuSuffix(6)}`;
};

/** Prefer existing internal SKU; otherwise generate from category. Ignores competitor SKUs. */
INTERNAL_SKU.resolveInternalSku = function resolveInternalSku(existing, category) {
  const candidates = Array.isArray(existing) ? existing : [existing];
  for (const c of candidates) {
    const s = String(c || '').trim().toUpperCase();
    if (INTERNAL_SKU.isInternalSku(s)) return s;
  }
  return INTERNAL_SKU.generateSku(category);
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = INTERNAL_SKU;
}
