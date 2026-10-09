import { aiViewsProvider } from './ai-views-provider';
import { openAiGenerateImage } from './openai-images';
import { imageHostConfigured, uploadHostedImage } from './image-host';
import { imgbbConfigured } from './imgbb';
import { falGenerateImage } from './providers/fal-ai';
import { geminiGenerateImage } from './providers/gemini-ai';
import { replicateGenerateImage } from './providers/replicate-ai';
import { cloudflareGenerateImage } from './providers/cloudflare-ai';
import { leonardoGenerateImage } from './providers/leonardo-ai';
import { stabilityGenerateImage } from './providers/stability-ai';
import { maybeUpscaleImage } from './image-upscale';

/** Stable URL for a generated view (ImgBB-hosted in production paths). */
export function isStoredViewUrl(url: string): boolean {
  const u = url.trim();
  if (!/^https?:\/\//i.test(u)) return false;
  if (/\bibb\.co\b/i.test(u) || /\bimgbb\.com\b/i.test(u)) return true;
  if (/\bcloudinary\.com\b/i.test(u) || /\bres\.cloudinary\.com\b/i.test(u)) return true;
  return aiViewsProvider() === 'mock';
}

async function hostGeneratedImage(bytes: Buffer, label: string): Promise<string> {
  if (!imageHostConfigured()) {
    throw new Error(
      'Image host not configured — set CLOUDINARY_URL (recommended on Render) or IMGBB_API_KEY',
    );
  }
  return uploadHostedImage(bytes, label);
}

async function generateImageBytes(
  provider: ReturnType<typeof aiViewsProvider>,
  prompt: string,
  referenceImage?: Buffer,
): Promise<Buffer> {
  switch (provider) {
    case 'openai':
      return openAiGenerateImage(prompt);
    case 'gemini':
      return geminiGenerateImage(prompt);
    case 'replicate':
      return replicateGenerateImage(prompt);
    case 'fal':
      return falGenerateImage(prompt);
    case 'stability':
      return stabilityGenerateImage(prompt);
    case 'leonardo':
      return leonardoGenerateImage(prompt);
    case 'cloudflare':
      return cloudflareGenerateImage({ prompt, referenceImage });
    default:
      throw new Error(`Image generation not supported for provider ${provider}`);
  }
}

/** Generate one view image and return a public URL. */
export async function generateViewImage(opts: {
  prompt: string;
  label: string;
  /** Mock mode: reuse this bytes instead of calling a paid API. */
  mockSourceBytes?: Buffer;
  mockFallbackUrl?: string;
  /** Product or face reference for img2img (Cloudflare, etc.). */
  referenceImageBytes?: Buffer;
}): Promise<string> {
  const provider = aiViewsProvider();

  if (provider === 'mock') {
    const bytes = opts.mockSourceBytes;
    if (bytes?.length && imageHostConfigured()) {
      try {
        return await hostGeneratedImage(bytes, `mock-${opts.label}`);
      } catch {
        /* fall through */
      }
    }
    const fallback = opts.mockFallbackUrl?.trim();
    if (fallback && /^https?:\/\//i.test(fallback)) {
      return fallback;
    }
    throw new Error(
      'Mock AI views: need Product image URL on the row, or configure Cloudinary/ImgBB for uploads',
    );
  }

  let png = await generateImageBytes(provider, opts.prompt, opts.referenceImageBytes);
  png = await maybeUpscaleImage(png);
  return hostGeneratedImage(png, `ai-view-${provider}-${opts.label}`);
}
