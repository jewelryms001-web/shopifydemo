/** Client-safe URL normalization (no Node imports). */

export function normalizeProductUrl(url: string) {
  try {
    const u = new URL(url.trim());
    u.hash = '';
    return u.href.replace(/\/$/, '');
  } catch {
    return url.trim().replace(/\/$/, '');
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