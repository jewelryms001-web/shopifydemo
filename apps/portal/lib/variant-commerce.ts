/** Stock written on every variant when the portal field is left blank. */
export const DEFAULT_VARIANT_QTY = 5;

export function parseVariantQty(
  value: unknown,
): { ok: true; qty: number } | { ok: false; error: string } {
  if (value === undefined || value === null || String(value).trim() === '') {
    return { ok: true, qty: DEFAULT_VARIANT_QTY };
  }
  const n = Number(String(value).trim());
  if (!Number.isInteger(n) || n < 0 || n > 9999) {
    return { ok: false, error: 'Qty each variant must be a whole number from 0 to 9999.' };
  }
  return { ok: true, qty: n };
}

/** Blank keeps the competitor price. A number is the sell price on every variant. */
export function parseSellPrice(
  value: unknown,
): { ok: true; price: string | null } | { ok: false; error: string } {
  if (value === undefined || value === null || String(value).trim() === '') {
    return { ok: true, price: null };
  }
  const n = Number(String(value).replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(n) || n <= 0) {
    return {
      ok: false,
      error: 'Sell price must be greater than 0, or leave it blank to use the competitor price.',
    };
  }
  return { ok: true, price: n.toFixed(2) };
}
