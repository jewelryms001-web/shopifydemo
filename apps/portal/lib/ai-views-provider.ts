/** Which backend generates AI product views. n8n always calls the same portal API. */

import { falConfigured } from './providers/fal-ai';
import { geminiConfigured } from './providers/gemini-ai';
import { replicateConfigured } from './providers/replicate-ai';
import { cloudflareConfigured } from './providers/cloudflare-ai';
import { leonardoConfigured } from './providers/leonardo-ai';
import { stabilityConfigured } from './providers/stability-ai';
import { openAiConfigured } from './openai-images';
import { imageHostConfigured } from './image-host';
import { imgbbConfigured } from './imgbb';

export type AiViewsProvider =
  | 'openai'
  | 'mock'
  | 'gemini'
  | 'leonardo'
  | 'cloudflare'
  | 'replicate'
  | 'fal'
  | 'stability';

export const AI_VIEWS_PROVIDERS: AiViewsProvider[] = [
  'openai',
  'gemini',
  'leonardo',
  'cloudflare',
  'replicate',
  'fal',
  'stability',
  'mock',
];

export type AiVisionBackend = 'openai' | 'gemini' | 'heuristic';

const PROVIDER_ALIASES: Record<string, AiViewsProvider> = {
  openai: 'openai',
  mock: 'mock',
  test: 'mock',
  stub: 'mock',
  gemini: 'gemini',
  google: 'gemini',
  'google-ai': 'gemini',
  replicate: 'replicate',
  fal: 'fal',
  'fal-ai': 'fal',
  stability: 'stability',
  'stability-ai': 'stability',
  leonardo: 'leonardo',
  'leonardo-ai': 'leonardo',
  cloudflare: 'cloudflare',
  'cloudflare-ai': 'cloudflare',
  workers: 'cloudflare',
  'workers-ai': 'cloudflare',
};

export function parseAiViewsProvider(raw: string | undefined): AiViewsProvider | null {
  const key = raw?.trim().toLowerCase();
  if (!key || key === 'auto') return null;
  return PROVIDER_ALIASES[key] ?? null;
}

export function providerHasCredentials(provider: AiViewsProvider): boolean {
  switch (provider) {
    case 'mock':
      return true;
    case 'openai':
      return openAiConfigured();
    case 'gemini':
      return geminiConfigured();
    case 'replicate':
      return replicateConfigured();
    case 'fal':
      return falConfigured();
    case 'stability':
      return stabilityConfigured();
    case 'leonardo':
      return leonardoConfigured();
    case 'cloudflare':
      return cloudflareConfigured();
    default:
      return false;
  }
}

/** First provider with credentials (OpenAI → Gemini → Replicate → Fal → Stability). */
export function detectAiViewsProvider(): AiViewsProvider | null {
  for (const p of ['openai', 'gemini', 'cloudflare', 'leonardo', 'replicate', 'fal', 'stability'] as AiViewsProvider[]) {
    if (providerHasCredentials(p)) return p;
  }
  return null;
}

export function aiViewsProvider(): AiViewsProvider {
  const explicit = parseAiViewsProvider(process.env.PORTAL_AI_VIEWS_PROVIDER);
  if (explicit) return explicit;
  return detectAiViewsProvider() ?? 'openai';
}

/** Generated PNG/JPEG must land on Cloudinary or ImgBB (or mock URL fallback) for sheet + Shopify. */
export function aiViewsStorageConfigured(): boolean {
  if (aiViewsProvider() === 'mock') return true;
  return imageHostConfigured();
}

export function aiProductViewsConfigured(): boolean {
  if (process.env.PORTAL_AI_VIEWS_ENABLED === 'false') return false;
  const provider = aiViewsProvider();
  if (provider === 'mock') return true;
  return providerHasCredentials(provider) && aiViewsStorageConfigured();
}

/** Vision for garment + face description (may differ from image provider). */
export function aiVisionBackend(): AiVisionBackend {
  const raw = process.env.PORTAL_AI_VISION_PROVIDER?.trim().toLowerCase();
  if (raw === 'heuristic' || raw === 'mock') return 'heuristic';
  if (raw === 'openai' && openAiConfigured()) return 'openai';
  if ((raw === 'gemini' || raw === 'google') && geminiConfigured()) return 'gemini';

  const imageProvider = aiViewsProvider();
  if (imageProvider === 'gemini' && geminiConfigured()) return 'gemini';
  if (imageProvider === 'openai' && openAiConfigured()) return 'openai';
  if (geminiConfigured()) return 'gemini';
  if (openAiConfigured()) return 'openai';
  return 'heuristic';
}

export function aiViewsProviderStatus(): {
  provider: AiViewsProvider;
  configured: boolean;
  vision: AiVisionBackend;
  storage: boolean;
  available: AiViewsProvider[];
} {
  const provider = aiViewsProvider();
  return {
    provider,
    configured: aiProductViewsConfigured(),
    vision: aiVisionBackend(),
    storage: aiViewsStorageConfigured(),
    available: AI_VIEWS_PROVIDERS.filter((p) => p === 'mock' || providerHasCredentials(p)),
  };
}
