/** Client-safe preview URLs (no Node imports). */

const CLOUDINARY_RE = /(^https?:\/\/)?res\.cloudinary\.com\//i;

function isCloudinaryUrl(url: string) {
  return CLOUDINARY_RE.test(url.trim());
}

/**
 * Insert a Cloudinary transformation segment after `/upload/` (skips if `segment` already present).
 */
export function cloudinaryWithTransform(url: string, segment: string): string {
  const raw = url.trim();
  if (!isCloudinaryUrl(raw) || !segment.trim()) return raw;
  const marker = '/upload/';
  const i = raw.indexOf(marker);
  if (i < 0) return raw;
  const head = raw.slice(0, i + marker.length);
  const tail = raw.slice(i + marker.length);
  const seg = segment.replace(/\/$/, '');
  if (tail.startsWith(`${seg}/`)) return raw;
  const versionIdx = tail.search(/(^|\/)v\d+\//);
  if (versionIdx >= 0) {
    const versionAndFile = tail.slice(versionIdx + (tail[versionIdx] === '/' ? 1 : 0));
    return `${head}${seg}/${versionAndFile}`;
  }
  return `${head}${seg}/${tail}`;
}

/** Sized down for the admin card so the browser does not muddy-scale huge originals. */
export function previewCardImageUrl(url: string): string {
  if (!url.trim()) return url;
  if (!isCloudinaryUrl(url)) return url;
  return cloudinaryWithTransform(
    url,
    'c_limit,w_420,h_560,q_auto:good,f_auto,dpr_2',
  );
}

/** Thumb strip in the multi-view gallery. */
export function previewThumbImageUrl(url: string): string {
  if (!url.trim()) return url;
  if (!isCloudinaryUrl(url)) return url;
  return cloudinaryWithTransform(url, 'c_fill,w_120,h_120,q_auto:good,f_auto,dpr_2,g_auto');
}

/** Lightbox — sharp but bounded so layout stays sane on 4K sources. */
export function previewLightboxImageUrl(url: string): string {
  if (!url.trim()) return url;
  if (!isCloudinaryUrl(url)) return url;
  return cloudinaryWithTransform(url, 'c_limit,w_1600,q_auto:best,f_auto,dpr_2');
}