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

function visionModel(): string {
  return process.env.GEMINI_VISION_MODEL?.trim() || 'gemini-2.0-flash';
}

function imageModel(): string {
  return process.env.GEMINI_IMAGE_MODEL?.trim() || 'imagen-3.0-generate-002';
}

export async function geminiVisionJson(opts: {
  instruction: string;
  images: Buffer[];
}): Promise<Record<string, unknown>> {
  const key = geminiApiKey();
  if (!key) throw new Error('GEMINI_API_KEY not set (Google AI Studio)');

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

  const model = visionModel();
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
    throw new Error(json.error?.message || `Gemini vision HTTP ${res.status}`);
  }
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '{}';
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { raw: text };
  }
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

async function geminiNativeImageGenerate(prompt: string): Promise<Buffer> {
  const key = geminiApiKey();
  const model =
    process.env.GEMINI_NATIVE_IMAGE_MODEL?.trim() || 'gemini-2.0-flash-preview-image-generation';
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
