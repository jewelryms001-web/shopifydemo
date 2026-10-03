import { parsePublicImageUrl } from './public-image-url';

const DEFAULT_ACCEPT =
  'image/avif,image/webp,image/apng,image/*,*/*;q=0.8';

export async function downloadImageBuffer(
  url: string,
  opts?: { timeoutMs?: number },
): Promise<{ buffer: Buffer; contentType: string }> {
  const raw = String(url || '').trim().replace(/&amp;/g, '&');
  const u = parsePublicImageUrl(raw) || raw;
  if (!u.startsWith('http')) {
    throw new Error('Invalid image URL');
  }
  const timeoutMs = opts?.timeoutMs ?? 45_000;
  const res = await fetch(u, {
    headers: {
      Accept: DEFAULT_ACCEPT,
      'User-Agent':
        'Mozilla/5.0 (compatible; ShopifyProductAddPortal/1.0; +https://github.com/Showrav88/shopifydemo)',
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`Image download HTTP ${res.status}`);
  }
  const contentType = res.headers.get('content-type') || 'image/jpeg';
  const ab = await res.arrayBuffer();
  const buffer = Buffer.from(ab);
  if (buffer.length < 512) {
    throw new Error('Downloaded image too small');
  }
  return { buffer, contentType };
}
