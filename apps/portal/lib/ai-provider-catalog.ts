import type { AiViewsProvider } from './ai-views-provider';
import { geminiConfiguredNativeImageModel, geminiConfiguredVisionModel } from './providers/gemini-ai';
import { cloudflareImageModel, cloudflareTextImageModel } from './providers/cloudflare-ai';
import { leonardoImageModel } from './providers/leonardo-ai';

export type ProviderCatalogEntry = {
  id: AiViewsProvider;
  label: string;
  envKeys: string[];
  recommendedImageModel: string;
  recommendedVisionModel?: string;
  notes: string;
};

export const AI_PROVIDER_CATALOG: ProviderCatalogEntry[] = [
  {
    id: 'gemini',
    label: 'Google Gemini',
    envKeys: ['GEMINI_API_KEY', 'GEMINI_MODEL', 'GEMINI_NATIVE_IMAGE_MODEL', 'IMGBB_API_KEY'],
    recommendedImageModel: 'gemini-2.5-flash-image (native)',
    recommendedVisionModel: 'gemini-3.5-flash-lite',
    notes: 'Vision cheap; image needs billing on Google AI.',
  },
  {
    id: 'cloudflare',
    label: 'Cloudflare Workers AI',
    envKeys: [
      'CLOUDFLARE_ACCOUNT_ID',
      'CLOUDFLARE_API_TOKEN',
      'CLOUDFLARE_AI_IMAGE_MODEL',
      'CLOUDINARY_URL',
      'PORTAL_IMAGE_STORAGE=cloudinary',
    ],
    recommendedImageModel: '@cf/stabilityai/stable-diffusion-xl-base-1.0',
    recommendedVisionModel: 'use GEMINI for vision (free Flash Lite)',
    notes:
      '~10k Neurons/day free — SDXL base img2img for product/face reference. SDXL Lightning + Flux Schnell are text-only (ping test). Runway img2img often blocked on free accounts.',
  },
  {
    id: 'replicate',
    label: 'Replicate',
    envKeys: ['REPLICATE_API_TOKEN', 'REPLICATE_IMAGE_MODEL', 'IMGBB_API_KEY'],
    recommendedImageModel: 'black-forest-labs/flux-schnell',
    notes: 'Pay per prediction — add credit at replicate.com/account/billing.',
  },
  {
    id: 'leonardo',
    label: 'Leonardo.ai',
    envKeys: ['LEONARDO_API_KEY', 'LEONARDO_IMAGE_MODEL', 'IMGBB_API_KEY'],
    recommendedImageModel: 'krea-2-turbo',
    notes: 'API credits separate from web 150 tokens/day.',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    envKeys: ['OPENAI_API_KEY', 'OPENAI_IMAGE_MODEL', 'OPENAI_VISION_MODEL', 'IMGBB_API_KEY'],
    recommendedImageModel: 'gpt-image-1',
    recommendedVisionModel: 'gpt-4o-mini',
    notes: 'Paid API; strong face/garment prompts.',
  },
  {
    id: 'fal',
    label: 'Fal.ai',
    envKeys: ['FAL_KEY', 'FAL_IMAGE_MODEL', 'IMGBB_API_KEY'],
    recommendedImageModel: 'fal-ai/flux/schnell',
    notes: 'Fast Flux models.',
  },
  {
    id: 'stability',
    label: 'Stability AI',
    envKeys: ['STABILITY_API_KEY', 'STABILITY_IMAGE_MODEL', 'IMGBB_API_KEY'],
    recommendedImageModel: 'core',
    notes: 'Stable Image API.',
  },
  {
    id: 'mock',
    label: 'Mock (free pipeline test)',
    envKeys: ['PORTAL_AI_VIEWS_PROVIDER=mock'],
    recommendedImageModel: 'n/a — reuses product URL',
    notes: 'No real AI images.',
  },
];

export function resolvedModelsFromEnv(): Record<string, string> {
  return {
    geminiVision: geminiConfiguredVisionModel(),
    geminiNativeImage: geminiConfiguredNativeImageModel(),
    leonardoImage: leonardoImageModel(),
    cloudflareImg2img: cloudflareImageModel(),
    cloudflareText: cloudflareTextImageModel(),
    replicateImage: process.env.REPLICATE_IMAGE_MODEL?.trim() || 'black-forest-labs/flux-schnell',
    openaiImage: process.env.OPENAI_IMAGE_MODEL?.trim() || 'gpt-image-1',
    openaiVision: process.env.OPENAI_VISION_MODEL?.trim() || 'gpt-4o-mini',
    falImage: process.env.FAL_IMAGE_MODEL?.trim() || 'fal-ai/flux/schnell',
    stabilityImage: process.env.STABILITY_IMAGE_MODEL?.trim() || 'core',
  };
}
