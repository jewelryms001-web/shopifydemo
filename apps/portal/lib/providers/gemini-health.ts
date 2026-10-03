import { imageHostConfigured, imageHostLabel } from '../image-host';
import { aiViewsProvider, aiViewsProviderStatus } from '../ai-views-provider';
import { leonardoConfigured, leonardoGenerateImage } from './leonardo-ai';
import {
  geminiApiKey,
  geminiConfigured,
  geminiConfiguredNativeImageModel,
  geminiConfiguredVisionModel,
  geminiGenerateImage,
  geminiVisionJson,
} from './gemini-ai';

export type HealthStep = {
  name: string;
  ok: boolean;
  detail?: string;
  error?: string;
  ms?: number;
};

/** 1×1 PNG for minimal vision probe. */
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

function keyHint(): string {
  const k = geminiApiKey();
  if (!k) return 'missing';
  if (k.length < 8) return `set (${k.length} chars — too short?)`;
  return `set (…${k.slice(-4)}, ${k.length} chars)`;
}

async function step(name: string, fn: () => Promise<string>): Promise<HealthStep> {
  const t0 = Date.now();
  try {
    const detail = await fn();
    return { name, ok: true, detail, ms: Date.now() - t0 };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    return { name, ok: false, error, ms: Date.now() - t0 };
  }
}

export async function runAiViewsHealthCheck(opts?: {
  testImage?: boolean;
}): Promise<{
  ok: boolean;
  ai: ReturnType<typeof aiViewsProviderStatus>;
  env: Record<string, string>;
  steps: HealthStep[];
}> {
  const testImage = opts?.testImage !== false;

  const env: Record<string, string> = {
    PORTAL_AI_VIEWS_PROVIDER: process.env.PORTAL_AI_VIEWS_PROVIDER?.trim() || '(auto)',
    GEMINI_MODEL: process.env.GEMINI_MODEL?.trim() || '(unset)',
    GEMINI_VISION_MODEL: geminiConfiguredVisionModel(),
    GEMINI_IMAGE_MODE: process.env.GEMINI_IMAGE_MODE?.trim() || '(imagen then native)',
    GEMINI_IMAGE_MODEL: process.env.GEMINI_IMAGE_MODEL?.trim() || 'imagen-3.0-generate-002',
    GEMINI_NATIVE_IMAGE_MODEL: geminiConfiguredNativeImageModel(),
    geminiApiKey: keyHint(),
    leonardoApiKey: leonardoConfigured() ? 'set' : 'missing',
    leonardoImageModel: process.env.LEONARDO_IMAGE_MODEL?.trim() || 'krea-2-turbo',
    imageStorage: imageHostConfigured() ? imageHostLabel() : 'missing',
  };

  const steps: HealthStep[] = [];
  const provider = aiViewsProvider();

  if (!geminiConfigured()) {
    if (provider === 'leonardo' && leonardoConfigured()) {
      steps.push({
        name: 'vision',
        ok: true,
        detail:
          'Leonardo for images — add GEMINI_API_KEY for face/product vision (recommended)',
      });
    } else {
      steps.push({
        name: 'gemini_api_key',
        ok: false,
        error: 'GEMINI_API_KEY not set on Render',
      });
      return { ok: false, ai: aiViewsProviderStatus(), env, steps };
    }
  } else {
  steps.push(
    await step('gemini_text_ping', async () => {
      const key = geminiApiKey();
      const model = geminiConfiguredVisionModel();
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: 'Reply with exactly: ok' }] }],
        }),
        signal: AbortSignal.timeout(30_000),
      });
      const json = (await res.json()) as {
        error?: { message?: string };
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      if (!res.ok) throw new Error(json.error?.message || `HTTP ${res.status}`);
      const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
      return `model=${model} reply=${text.slice(0, 40)}`;
    }),
  );

  steps.push(
    await step('gemini_vision_json', async () => {
      const out = await geminiVisionJson({
        instruction:
          'Return JSON: {"garment_summary":"test","dominant_color":"grey","face_description":"test face"}',
        images: [TINY_PNG, TINY_PNG],
      });
      return `garment_summary=${String(out.garment_summary || '').slice(0, 40)}`;
    }),
  );
  }

  steps.push({
    name: 'image_storage',
    ok: imageHostConfigured(),
    error: imageHostConfigured()
      ? undefined
      : 'CLOUDINARY_URL or IMGBB_API_KEY missing — generated views cannot be stored',
  });

  if (testImage) {
    if (provider === 'leonardo' && leonardoConfigured()) {
      steps.push(
        await step('leonardo_image_one', async () => {
          const buf = await leonardoGenerateImage(
            'Plain grey studio product photo test, no text, no logos.',
          );
          return `bytes=${buf.length}`;
        }),
      );
    } else if (provider === 'gemini' || provider === 'openai') {
      steps.push(
        await step('gemini_image_one', async () => {
          const buf = await geminiGenerateImage(
            'Plain grey square product photo test, no text, no logos, 512px studio.',
          );
          return `bytes=${buf.length}`;
        }),
      );
    }
  }

  const ok = steps.every((s) => s.ok);
  return { ok, ai: aiViewsProviderStatus(), env, steps };
}
