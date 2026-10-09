import { classifyAiError, type AiTestResultCode } from './ai-error-codes';
import {
  aiViewsProvider,
  aiViewsProviderStatus,
  providerHasCredentials,
  type AiViewsProvider,
} from './ai-views-provider';
import { imageHostBackend, imageHostConfigured, imageHostLabel } from './image-host';
import { uploadHostedImage } from './image-host';
import { openAiConfigured, openAiGenerateImage, openAiVisionJson } from './openai-images';
import { geminiConfiguredVisionModel, geminiGenerateImage, geminiVisionJson } from './providers/gemini-ai';
import { replicateGenerateImage, replicateToken } from './providers/replicate-ai';
import { cloudflareConfigured, cloudflareGenerateImage, cloudflarePing } from './providers/cloudflare-ai';
import { leonardoConfigured, leonardoGenerateImage } from './providers/leonardo-ai';
import { falConfigured, falGenerateImage } from './providers/fal-ai';
import { stabilityConfigured, stabilityGenerateImage } from './providers/stability-ai';

export type AiProviderTestStep = {
  id: string;
  ok: boolean;
  code: AiTestResultCode;
  message: string;
  ms?: number;
};

export type AiProviderTestReport = {
  provider: AiViewsProvider;
  configured: boolean;
  activeOnRender: boolean;
  tests: AiProviderTestStep[];
  ok: boolean;
};

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

async function runStep(
  id: string,
  fn: () => Promise<string>,
): Promise<AiProviderTestStep> {
  const t0 = Date.now();
  try {
    const detail = await fn();
    return {
      id,
      ok: true,
      code: 'SUCCESS',
      message: detail,
      ms: Date.now() - t0,
    };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return {
      id,
      ok: false,
      code: classifyAiError(message),
      message: message.slice(0, 500),
      ms: Date.now() - t0,
    };
  }
}

async function replicateAccountPing(): Promise<string> {
  const token = replicateToken();
  if (!token) throw new Error('REPLICATE_API_TOKEN not set');
  const res = await fetch('https://api.replicate.com/v1/account', {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json()) as Record<string, unknown>;
  if (!res.ok) throw new Error(String(json.detail || json.error || `HTTP ${res.status}`));
  return `account ok (${String(json.username || 'replicate')})`;
}

export async function testAiProvider(
  provider: AiViewsProvider,
  opts?: { includeImage?: boolean },
): Promise<AiProviderTestReport> {
  const includeImage = Boolean(opts?.includeImage);
  const active = aiViewsProvider();
  const tests: AiProviderTestStep[] = [];

  if (!providerHasCredentials(provider) && provider !== 'mock') {
    return {
      provider,
      configured: false,
      activeOnRender: active === provider,
      tests: [
        {
          id: 'env',
          ok: false,
          code: 'NOT_CONFIGURED',
          message: `API key/env missing for ${provider}`,
        },
      ],
      ok: false,
    };
  }

  const host = imageHostBackend();
  tests.push({
    id: 'storage',
    ok: imageHostConfigured(),
    code: imageHostConfigured() ? 'SUCCESS' : 'NOT_CONFIGURED',
    message: imageHostConfigured()
      ? `${imageHostLabel()} configured (${host === 'cloudinary' ? 'CLOUDINARY_*' : 'IMGBB_API_KEY'})`
      : 'Set CLOUDINARY_URL on Render (recommended) or IMGBB_API_KEY',
  });
  if (imageHostConfigured() && includeImage) {
    tests.push(
      await runStep('storage_upload', async () => {
        const buf = TINY_PNG;
        const url = await uploadHostedImage(buf, 'connect-storage-test');
        return `upload ok ${url.slice(0, 60)}…`;
      }),
    );
  }

  switch (provider) {
    case 'gemini':
      tests.push(
        await runStep('vision_text', async () => {
          const model = geminiConfiguredVisionModel();
          const key = process.env.GEMINI_API_KEY?.trim();
          if (!key) throw new Error('GEMINI_API_KEY not set');
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: 'Reply: ok' }] }],
            }),
            signal: AbortSignal.timeout(30_000),
          });
          const json = (await res.json()) as { error?: { message?: string } };
          if (!res.ok) throw new Error(json.error?.message || `HTTP ${res.status}`);
          return `vision ping model=${model}`;
        }),
      );
      tests.push(
        await runStep('vision_json', async () => {
          await geminiVisionJson({
            instruction: 'Return JSON: {"garment_summary":"ok","dominant_color":"grey","face_description":"test"}',
            images: [TINY_PNG],
          });
          return 'vision JSON with image ok';
        }),
      );
      if (includeImage) {
        tests.push(
          await runStep('image_one', async () => {
            const buf = await geminiGenerateImage('Grey studio product test square, no text.');
            return `image bytes=${buf.length}`;
          }),
        );
      }
      break;

    case 'openai':
      if (!openAiConfigured()) {
        tests.push({
          id: 'env',
          ok: false,
          code: 'NOT_CONFIGURED',
          message: 'OPENAI_API_KEY not set',
        });
        break;
      }
      tests.push(
        await runStep('vision_json', async () => {
          await openAiVisionJson({
            instruction: 'Return JSON: {"garment_summary":"ok","dominant_color":"grey","face_description":"test"}',
            images: [TINY_PNG],
          });
          return 'OpenAI vision ok';
        }),
      );
      if (includeImage) {
        tests.push(
          await runStep('image_one', async () => {
            const buf = await openAiGenerateImage('Grey studio product test, no logos.');
            return `image bytes=${buf.length}`;
          }),
        );
      }
      break;

    case 'cloudflare':
      if (!cloudflareConfigured()) break;
      if (includeImage) {
        tests.push(
          await runStep('image_img2img', async () => {
            const refRes = await fetch('https://placehold.co/512x512/png', {
              signal: AbortSignal.timeout(20_000),
            });
            if (!refRes.ok) throw new Error(`reference fetch HTTP ${refRes.status}`);
            const refBuf = Buffer.from(await refRes.arrayBuffer());
            const buf = await cloudflareGenerateImage({
              prompt: 'Studio product photo test, neutral grey background',
              referenceImage: refBuf,
              allowTextFallback: false,
            });
            return `img2img bytes=${buf.length}`;
          }),
        );
      } else {
        tests.push(await runStep('text_image_ping', () => cloudflarePing()));
      }
      break;

    case 'replicate':
      tests.push(await runStep('account', () => replicateAccountPing()));
      if (includeImage) {
        tests.push(
          await runStep('image_one', async () => {
            const buf = await replicateGenerateImage('Grey studio product test, no logos.');
            return `image bytes=${buf.length}`;
          }),
        );
      } else {
        tests.push({
          id: 'image_skipped',
          ok: true,
          code: 'SUCCESS',
          message:
            'Image test skipped (costs credit). Enable “Test 1 image” to verify predictions — needs billing credit.',
        });
      }
      break;

    case 'leonardo':
      if (!leonardoConfigured()) break;
      if (includeImage) {
        tests.push(
          await runStep('image_one', async () => {
            const buf = await leonardoGenerateImage('Grey studio product test, no logos.');
            return `image bytes=${buf.length}`;
          }),
        );
      } else {
        tests.push({
          id: 'image_skipped',
          ok: true,
          code: 'SUCCESS',
          message: 'Key present. Enable “Test 1 image” to spend 1 API credit.',
        });
      }
      break;

    case 'fal':
      if (includeImage) {
        tests.push(
          await runStep('image_one', async () => {
            const buf = await falGenerateImage('Grey studio product test.');
            return `image bytes=${buf.length}`;
          }),
        );
      } else {
        tests.push({
          id: 'env',
          ok: falConfigured(),
          code: falConfigured() ? 'SUCCESS' : 'NOT_CONFIGURED',
          message: falConfigured() ? 'FAL_KEY set — enable image test to verify' : 'FAL_KEY missing',
        });
      }
      break;

    case 'stability':
      if (includeImage) {
        tests.push(
          await runStep('image_one', async () => {
            const buf = await stabilityGenerateImage('Grey studio product test.');
            return `image bytes=${buf.length}`;
          }),
        );
      } else {
        tests.push({
          id: 'env',
          ok: stabilityConfigured(),
          code: stabilityConfigured() ? 'SUCCESS' : 'NOT_CONFIGURED',
          message: stabilityConfigured()
            ? 'STABILITY_API_KEY set — enable image test to verify'
            : 'STABILITY_API_KEY missing',
        });
      }
      break;

    case 'mock':
      tests.push({
        id: 'mock',
        ok: true,
        code: 'SUCCESS',
        message: 'Mock provider — no external AI billing',
      });
      break;
  }

  const ok = tests.every((t) => t.ok);
  return {
    provider,
    configured: providerHasCredentials(provider) || provider === 'mock',
    activeOnRender: active === provider,
    tests,
    ok,
  };
}

export async function testAllAiProviders(opts?: {
  includeImage?: boolean;
  providers?: AiViewsProvider[];
}): Promise<{
  summary: ReturnType<typeof aiViewsProviderStatus>;
  results: AiProviderTestReport[];
}> {
  const list =
    opts?.providers ??
    (['gemini', 'cloudflare', 'replicate', 'leonardo', 'openai', 'fal', 'stability', 'mock'] as AiViewsProvider[]);
  const results: AiProviderTestReport[] = [];
  for (const p of list) {
    if (p === 'mock' || providerHasCredentials(p)) {
      results.push(await testAiProvider(p, opts));
    } else {
      results.push({
        provider: p,
        configured: false,
        activeOnRender: aiViewsProvider() === p,
        tests: [
          {
            id: 'env',
            ok: false,
            code: 'NOT_CONFIGURED',
            message: 'No API key on Render for this provider',
          },
        ],
        ok: false,
      });
    }
  }
  return { summary: aiViewsProviderStatus(), results };
}
