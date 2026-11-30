/** Client-safe URL normalization (no Node imports). */

/** Two URLs pasted in one cell (e.g. …ironhttps://…) — keep the first only. */
export function coalesceFirstProductUrl(raw: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const re = /https?:\/\//gi;
  const hits = [...s.matchAll(re)];
  if (hits.length > 1 && hits[1].index != null) {
    return s.slice(0, hits[1].index).trim();
  }
  return s;
}

export function normalizeProductUrl(url: string) {
  const trimmed = coalesceFirstProductUrl(url);
  try {
    const u = new URL(trimmed);
    u.hash = '';
    return u.href.replace(/\/$/, '');
  } catch {
    return trimmed.replace(/\/$/, '');
  }
}

export function productUrlsMatch(a: string, b: string) {
  const na = normalizeProductUrl(a);
  const nb = normalizeProductUrl(b);
  if (na === nb) return true;
  try {
    const ua = new URL(na);
    const ub = new URL(nb);
    ua.hash = '';
    ub.hash = '';
    ua.search = '';
    ub.search = '';
    if (ua.href.replace(/\/$/, '') === ub.href.replace(/\/$/, '')) return true;
  } catch {
    /* ignore */
  }
  return false;
}