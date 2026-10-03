/** Google AI Studio (Gemini API) — vision + Imagen / Gemini image output. */

import { mimeFromBuffer } from '../image-bytes';

export function geminiApiKey(): string {
  return (
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_AI_API_KEY?.trim() ||
    process.env.GOOGLE_API_KEY?.trim() ||
    ''
  );
}

export function geminiConfigured(): boolean {
  return Boolean(geminiApiKey());
}

/** Free-tier / low-quota models first (same family as Lovable GEMINI_MODEL). */
const VISION_MODEL_FALLBACKS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-3.6-flash',
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash',
  'gemini-1.5-flash',
  'gemini-2.0-flash-lite',
  'gemini-1.5-flash-8b',
] as const;

/** Same key as other apps; vision id from GEMINI_VISION_MODEL or GEMINI_MODEL. */
export function geminiConfiguredVisionModel(): string {
  return (
    process.env.GEMINI_VISION_MODEL?.trim() ||
    process.env.GEMINI_MODEL?.trim() ||
    'gemini-3.5-flash-lite'
  );
}

/** Stable image model — avoid *preview* ids (often free-tier limit 0). */
const NATIVE_IMAGE_FALLBACKS = ['gemini-2.5-flash-image'] as const;

export function geminiConfiguredNativeImageModel(): string {
  const raw = process.env.GEMINI_NATIVE_IMAGE_MODEL?.trim() || 'gemini-2.5-flash-image';
  if (/preview-image|preview-image-generation/i.test(raw)) {
    return 'gemini-2.5-flash-image';
  }
  return raw;
}

function modelsToTry(configured: string | undefined, fallbacks: readonly string[]): string[] {
  const out: string[] = [];
  const add = (m: string) => {
    const t = m.trim();
    if (t && !out.includes(t)) out.push(t);
  };
  add(configured || '');
  for (const m of fallbacks) add(m);
  return out;
}

function visionModelsToTry(): string[] {
  return modelsToTry(geminiConfiguredVisionModel(), VISION_MODEL_FALLBACKS);
}

function isModelUnavailableMessage(msg: string): boolean {
  return /no longer available|not found|does not exist|deprecated|invalid model/i.test(msg);
}

function isRetriableImageError(msg: string): boolean {
  return (
    isModelUnavailableMessage(msg) ||
    /quota exceeded|rate limit|billing|free_tier|limit:\s*0/i.test(msg)
  );
}

export function formatGeminiQuotaHint(message: string): string | null {
  if (!/quota exceeded|free_tier|billing details/i.test(message)) return null;
  return (
    'Google AI free tier does not include image generation for this model (limit 0). ' +
    'Enable billing at https://aistudio.google.com or set PORTAL_AI_VIEWS_PROVIDER=replicate|fal|openai. ' +
    'On Render use GEMINI_NATIVE_IMAGE_MODEL=gemini-2.5-flash-image (not *preview-image*). ' +
    'Vision can stay on GEMINI_MODEL=gemini-3.5-flash-lite.'
  );
}

async function geminiGenerateContentVision(
  model: string,
  parts: Array<{ text?: string; inline_data?: { mime_type: string; data: string } }>,
): Promise<Record<string, unknown>> {
  const key = geminiApiKey();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    }),
    signal: AbortSignal.timeout(90_000),
  });

  const json = (await res.json()) as {
    error?: { message?: string };
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  if (!res.ok) {
    const msg = json.error?.message || `Gemini vision HTTP ${res.status}`;
    throw new Error(msg);
  }
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '{}';
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { raw: text };
  }
}

function imageModel(): string {
  return process.env.GEMINI_IMAGE_MODEL?.trim() || 'imagen-3.0-generate-002';
}

export async function geminiVisionJson(opts: {
  instruction: string;
  images: Buffer[];
}): Promise<Record<string, unknown>> {
  if (!geminiConfigured()) throw new Error('GEMINI_API_KEY not set (Google AI Studio)');

  const parts: Array<{ text?: string; inline_data?: { mime_type: string; data: string } }> = [
    { text: opts.instruction },
  ];
  for (const img of opts.images) {
    parts.push({
      inline_data: {
        mime_type: mimeFromBuffer(img),
        data: img.toString('base64'),
      },
    });
  }

  const models = visionModelsToTry();
  let lastErr: Error | null = null;
  for (const model of models) {
    try {
      return await geminiGenerateContentVision(model, parts);
    } catch (e) {
      const err = e instanceof Error ? e : new Error(String(e));
      lastErr = err;
      if (!isModelUnavailableMessage(err.message)) throw err;
    }
  }
  throw new Error(
    lastErr?.message ||
      `Gemini vision failed for models: ${models.join(', ')}. Set GEMINI_VISION_MODEL=gemini-2.5-flash on Render.`,
  );
}

async function geminiImagenGenerate(prompt: string): Promise<Buffer> {
  const key = geminiApiKey();
  const model = imageModel();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:predict?key=${encodeURIComponent(key)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      instances: [{ prompt }],
      parameters: { sampleCount: 1, aspectRatio: '1:1' },
    }),
    signal: AbortSignal.timeout(180_000),
  });

  const json = (await res.json()) as {
    error?: { message?: string };
    predictions?: { bytesBase64Encoded?: string; mimeType?: string }[];
  };
  if (!res.ok) {
    throw new Error(json.error?.message || `Gemini Imagen HTTP ${res.status}`);
  }
  const b64 = json.predictions?.[0]?.bytesBase64Encoded;
  if (!b64) throw new Error('Gemini Imagen: empty image bytes');
  return Buffer.from(b64, 'base64');
}

async function geminiNativeImageGenerateOne(model: string, prompt: string): Promise<Buffer> {
  const key = geminiApiKey();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
    }),
    signal: AbortSignal.timeout(180_000),
  });

  const json = (await res.json()) as {
    error?: { message?: string };
    candidates?: {
      content?: {
        parts?: { inline_data?: { mime_type?: string; data?: string } }[];
      };
    }[];
  };
  if (!res.ok) {
    throw new Error(json.error?.message || `Gemini image HTTP ${res.status}`);
  }
  const parts = json.candidates?.[0]?.content?.parts || [];
  for (const part of parts) {
    const data = part.inline_data?.data;
    if (data) return Buffer.from(data, 'base64');
  }
  throw new Error('Gemini image: no inline_data in response');
}

async function geminiNativeImageGenerate(prompt: string): Promise<Buffer> {
  const models = modelsToTry(geminiConfiguredNativeImageModel(), NATIVE_IMAGE_FALLBACKS);
  let lastErr: Error | null = null;
  for (const model of models) {
    try {
      return await geminiNativeImageGenerateOne(model, prompt);
    } catch (e) {
      const err = e instanceof Error ? e : new Error(String(e));
      lastErr = err;
      if (!isRetriableImageError(err.message)) throw err;
    }
  }
  const hint = lastErr ? formatGeminiQuotaHint(lastErr.message) : null;
  if (hint) throw new Error(`${lastErr!.message.split('\n')[0]} — ${hint}`);
  throw lastErr || new Error('Gemini native image generation failed');
}

export async function geminiGenerateImage(prompt: string): Promise<Buffer> {
  if (!geminiConfigured()) throw new Error('GEMINI_API_KEY not set');
  const mode = process.env.GEMINI_IMAGE_MODE?.trim().toLowerCase();
  if (mode === 'native') {
    return geminiNativeImageGenerate(prompt);
  }
  try {
    return await geminiImagenGenerate(prompt);
  } catch (imagenErr) {
    if (mode === 'imagen') throw imagenErr;
    return geminiNativeImageGenerate(prompt);
  }
}
