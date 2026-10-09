/** Optional upscale before ImgBB / Shopify (Replicate Real-ESRGAN). */

import { fetchImageBytes } from './image-bytes';

export function upscaleEnabled(): boolean {
  const mode = process.env.PORTAL_IMAGE_UPSCALE?.trim().toLowerCase();
  if (mode === 'false' || mode === 'off' || mode === '0') return false;
  if (mode === 'replicate') return Boolean(process.env.REPLICATE_API_TOKEN?.trim());
  return false;
}

async function replicateUpscale(imageBytes: Buffer): Promise<Buffer> {
  const token = process.env.REPLICATE_API_TOKEN?.trim();
  if (!token) throw new Error('REPLICATE_API_TOKEN required for PORTAL_IMAGE_UPSCALE=replicate');

  const b64 = imageBytes.toString('base64');
  const dataUri = `data:image/png;base64,${b64}`;

  const createRes = await fetch('https://api.replicate.com/v1/models/nightmareai/real-esrgan/predictions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      input: {
        image: dataUri,
        scale: Number(process.env.PORTAL_UPSCALE_FACTOR || 2) || 2,
        face_enhance: false,
      },
    }),
    signal: AbortSignal.timeout(60_000),
  });
  const created = (await createRes.json()) as { id?: string; error?: string };
  if (!createRes.ok || !created.id) {
    throw new Error(created.error || `Upscale create HTTP ${createRes.status}`);
  }

  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    const poll = await fetch(`https://api.replicate.com/v1/predictions/${created.id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = (await poll.json()) as { status?: string; output?: string; error?: string };
    if (json.status === 'succeeded' && json.output) {
      return fetchImageBytes(json.output);
    }
    if (json.status === 'failed') throw new Error(json.error || 'Upscale failed');
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error('Upscale timed out');
}

export async function maybeUpscaleImage(bytes: Buffer): Promise<Buffer> {
  if (!upscaleEnabled()) return bytes;
  try {
    return await replicateUpscale(bytes);
  } catch (e) {
    if (process.env.PORTAL_UPSCALE_REQUIRED === 'true') throw e;
    console.warn('Upscale skipped:', e);
    return bytes;
  }
}
