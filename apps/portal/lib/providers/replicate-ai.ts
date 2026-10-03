/** Replicate predictions API — text-to-image (Flux, etc.). */

import { fetchImageBytes } from '../image-bytes';

export function replicateToken(): string {
  return process.env.REPLICATE_API_TOKEN?.trim() || '';
}

export function replicateConfigured(): boolean {
  return Boolean(replicateToken());
}

function imageModelSlug(): string {
  const raw =
    process.env.REPLICATE_IMAGE_MODEL?.trim() ||
    'black-forest-labs/flux-schnell';
  return raw.replace(/^https:\/\/replicate\.com\//, '').replace(/\/+$/, '');
}

async function waitPrediction(id: string, token: string): Promise<Record<string, unknown>> {
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline) {
    const res = await fetch(`https://api.replicate.com/v1/predictions/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(30_000),
    });
    const json = (await res.json()) as Record<string, unknown> & {
      status?: string;
      error?: string;
    };
    if (!res.ok) {
      throw new Error(String(json.error || `Replicate poll HTTP ${res.status}`));
    }
    if (json.status === 'succeeded') return json;
    if (json.status === 'failed' || json.status === 'canceled') {
      throw new Error(String(json.error || `Replicate ${json.status}`));
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error('Replicate prediction timed out');
}

export async function replicateGenerateImage(prompt: string): Promise<Buffer> {
  const token = replicateToken();
  if (!token) throw new Error('REPLICATE_API_TOKEN not set');

  const slug = imageModelSlug();
  const isVersionHash = /^[a-f0-9]{64}$/i.test(slug);
  const createUrl = isVersionHash
    ? 'https://api.replicate.com/v1/predictions'
    : `https://api.replicate.com/v1/models/${slug}/predictions`;

  const input = {
    prompt,
    aspect_ratio: '1:1',
    output_format: 'png',
    num_outputs: 1,
  };
  const body = isVersionHash ? { version: slug, input } : { input };

  const res = await fetch(createUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });

  const created = (await res.json()) as { id?: string; error?: string; detail?: string };
  if (!res.ok) {
    throw new Error(created.error || created.detail || `Replicate create HTTP ${res.status}`);
  }
  if (!created.id) throw new Error('Replicate: missing prediction id');

  const done = await waitPrediction(created.id, token);
  const output = done.output;
  let url: string | undefined;
  if (Array.isArray(output)) url = String(output[0] || '').trim();
  else if (typeof output === 'string') url = output.trim();

  if (!url) throw new Error('Replicate: empty output URL');
  return fetchImageBytes(url);
}
