/** fal.ai — Flux and other image models. */

import { fetchImageBytes } from '../image-bytes';

export function falApiKey(): string {
  return process.env.FAL_KEY?.trim() || process.env.FAL_API_KEY?.trim() || '';
}

export function falConfigured(): boolean {
  return Boolean(falApiKey());
}

function falModelPath(): string {
  const raw = process.env.FAL_IMAGE_MODEL?.trim() || 'fal-ai/flux/schnell';
  return raw.replace(/^https:\/\/fal\.run\//, '').replace(/\/+$/, '');
}

export async function falGenerateImage(prompt: string): Promise<Buffer> {
  const key = falApiKey();
  if (!key) throw new Error('FAL_KEY not set');

  const model = falModelPath();
  const url = `https://fal.run/${model}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Key ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      prompt,
      image_size: 'square',
      num_images: 1,
    }),
    signal: AbortSignal.timeout(180_000),
  });

  const json = (await res.json()) as {
    detail?: string;
    images?: { url?: string }[];
    image?: { url?: string };
  };
  if (!res.ok) {
    throw new Error(json.detail || `Fal HTTP ${res.status}`);
  }
  const imageUrl =
    json.images?.[0]?.url || json.image?.url || (json as { url?: string }).url;
  if (!imageUrl) throw new Error('Fal: no image URL in response');
  return fetchImageBytes(imageUrl);
}
