/** Stability AI — Stable Image generate API. */

export function stabilityApiKey(): string {
  return process.env.STABILITY_API_KEY?.trim() || '';
}

export function stabilityConfigured(): boolean {
  return Boolean(stabilityApiKey());
}

function stabilityEndpoint(): string {
  const model = process.env.STABILITY_IMAGE_MODEL?.trim().toLowerCase() || 'core';
  if (model === 'sd3' || model === 'sd3.5') {
    return 'https://api.stability.ai/v2beta/stable-image/generate/sd3';
  }
  if (model === 'ultra') {
    return 'https://api.stability.ai/v2beta/stable-image/generate/ultra';
  }
  return 'https://api.stability.ai/v2beta/stable-image/generate/core';
}

export async function stabilityGenerateImage(prompt: string): Promise<Buffer> {
  const key = stabilityApiKey();
  if (!key) throw new Error('STABILITY_API_KEY not set');

  const form = new FormData();
  form.append('prompt', prompt);
  form.append('aspect_ratio', '1:1');
  form.append('output_format', 'png');

  const res = await fetch(stabilityEndpoint(), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      Accept: 'image/*',
    },
    body: form,
    signal: AbortSignal.timeout(180_000),
  });

  if (!res.ok) {
    let msg = `Stability HTTP ${res.status}`;
    try {
      const err = (await res.json()) as { errors?: string[]; message?: string };
      msg = err.errors?.join('; ') || err.message || msg;
    } catch {
      /* binary error body */
    }
    throw new Error(msg);
  }
  return Buffer.from(await res.arrayBuffer());
}
