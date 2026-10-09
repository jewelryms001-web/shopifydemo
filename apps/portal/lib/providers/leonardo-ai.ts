/** Leonardo.ai — fast API credits (e.g. Krea 2 Turbo). https://docs.leonardo.ai */

import { fetchImageBytes } from '../image-bytes';

export function leonardoApiKey(): string {
  return process.env.LEONARDO_API_KEY?.trim() || process.env.LEONARDO_API_TOKEN?.trim() || '';
}

export function leonardoConfigured(): boolean {
  return Boolean(leonardoApiKey());
}

/** Fast models for testing; override with LEONARDO_IMAGE_MODEL */
export function leonardoImageModel(): string {
  return process.env.LEONARDO_IMAGE_MODEL?.trim() || 'krea-2-turbo';
}

function authHeaders(): Record<string, string> {
  return {
    accept: 'application/json',
    authorization: `Bearer ${leonardoApiKey()}`,
    'content-type': 'application/json',
  };
}

function extractGenerationId(json: Record<string, unknown>): string {
  const top = json.generationId;
  if (typeof top === 'string' && top) return top;
  const job = json.sdGenerationJob as { generationId?: string } | undefined;
  if (job?.generationId) return job.generationId;
  const gen = json.generate as { generationId?: string } | undefined;
  if (gen?.generationId) return gen.generationId;
  throw new Error('Leonardo: missing generationId in create response');
}

function extractImageUrls(json: Record<string, unknown>): string[] {
  const urls: string[] = [];
  const push = (u: unknown) => {
    const s = String(u ?? '').trim();
    if (s.startsWith('http') && !urls.includes(s)) urls.push(s);
  };

  const pk = json.generations_by_pk as Record<string, unknown> | undefined;
  const images =
    (pk?.generated_images as unknown[]) ||
    (json.generated_images as unknown[]) ||
    (json.images as unknown[]);

  if (Array.isArray(images)) {
    for (const item of images) {
      if (item && typeof item === 'object') {
        const o = item as Record<string, unknown>;
        push(o.url);
        push(o.imageUrl);
      }
    }
  }

  const gen = json.generation as Record<string, unknown> | undefined;
  if (gen?.generated_images && Array.isArray(gen.generated_images)) {
    for (const item of gen.generated_images as Record<string, unknown>[]) {
      push(item.url);
    }
  }

  return urls;
}

function extractStatus(json: Record<string, unknown>): string {
  const pk = json.generations_by_pk as { status?: string } | undefined;
  return String(pk?.status || json.status || '').toUpperCase();
}

async function pollLeonardoGeneration(id: string): Promise<string> {
  const token = leonardoApiKey();
  const deadline = Date.now() + 180_000;
  let delay = 2000;

  while (Date.now() < deadline) {
    for (const path of [
      `https://cloud.leonardo.ai/api/rest/v2/generations/${id}`,
      `https://cloud.leonardo.ai/api/rest/v1/generations/${id}`,
    ]) {
      const res = await fetch(path, {
        headers: { accept: 'application/json', authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(30_000),
      });
      if (res.status === 404) continue;
      const json = (await res.json()) as Record<string, unknown>;
      if (!res.ok) {
        throw new Error(String(json.error || json.message || `Leonardo poll HTTP ${res.status}`));
      }

      const status = extractStatus(json);
      const urls = extractImageUrls(json);
      if (status === 'COMPLETE' && urls.length) return urls[0];
      if (status === 'FAILED') throw new Error('Leonardo generation FAILED');
      if (urls.length && !status) return urls[0];
    }

    await new Promise((r) => setTimeout(r, delay));
    delay = Math.min(delay * 1.4, 8000);
  }
  throw new Error('Leonardo generation timed out');
}

export async function leonardoGenerateImage(prompt: string): Promise<Buffer> {
  if (!leonardoConfigured()) {
    throw new Error('LEONARDO_API_KEY not set — create key at app.leonardo.ai → API Access');
  }

  const model = leonardoImageModel();
  const quantity = Math.min(Math.max(Number(process.env.LEONARDO_IMAGE_QUANTITY || 1) || 1, 1), 4);

  const bodyV2 = {
    model,
    public: false,
    parameters: {
      prompt: prompt.slice(0, 9900),
      width: 1024,
      height: 1024,
      quantity,
      prompt_enhance: process.env.LEONARDO_PROMPT_ENHANCE?.trim() || 'OFF',
    },
  };

  let createRes = await fetch('https://cloud.leonardo.ai/api/rest/v2/generations', {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(bodyV2),
    signal: AbortSignal.timeout(60_000),
  });

  let created = (await createRes.json()) as Record<string, unknown>;

  if (!createRes.ok) {
    throw new Error(
      String(created.error || created.message || `Leonardo create HTTP ${createRes.status}`),
    );
  }

  let generationId: string;
  try {
    generationId = extractGenerationId(created);
  } catch {
    throw new Error('Leonardo: unexpected create response — check LEONARDO_IMAGE_MODEL');
  }

  const imageUrl = await pollLeonardoGeneration(generationId);
  return fetchImageBytes(imageUrl);
}
