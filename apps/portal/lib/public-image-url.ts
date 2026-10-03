/** Accept https (or http) URLs that point at a fetchable image for model-face storage. */
export function parsePublicImageUrl(raw: unknown): string | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (!u.hostname) return null;
  return u.toString();
}
