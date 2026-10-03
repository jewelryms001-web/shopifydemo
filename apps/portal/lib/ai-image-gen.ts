import { aiViewsProvider } from './ai-views-provider';
import { openAiConfigured, openAiGenerateImage } from './openai-images';
import { imgbbConfigured, uploadToImgbb } from './imgbb';

/** Stable URL for a generated view (ImgBB-hosted in production paths). */
export function isStoredViewUrl(url: string): boolean {
  const u = url.trim();
  if (!/^https?:\/\//i.test(u)) return false;
  if (/\bibb\.co\b/i.test(u) || /\bimgbb\.com\b/i.test(u)) return true;
  return aiViewsProvider() === 'mock';
}

/** Generate one view image and return a public URL. */
export async function generateViewImage(opts: {
  prompt: string;
  label: string;
  /** Mock mode: reuse this bytes instead of calling OpenAI. */
  mockSourceBytes?: Buffer;
  mockFallbackUrl?: string;
}): Promise<string> {
  if (aiViewsProvider() === 'mock') {
    const bytes = opts.mockSourceBytes;
    if (bytes?.length && imgbbConfigured()) {
      try {
        const uploaded = await uploadToImgbb(bytes, { name: `mock-${opts.label}` });
        return uploaded.url;
      } catch {
        /* fall through to URL fallback */
      }
    }
    const fallback = opts.mockFallbackUrl?.trim();
    if (fallback && /^https?:\/\//i.test(fallback)) {
      return fallback;
    }
    throw new Error(
      'Mock AI views: need Product image URL on the row (ImgBB upload from Render may be blocked — URL fallback still works)',
    );
  }

  if (!openAiConfigured()) {
    throw new Error('OPENAI_API_KEY not set on portal');
  }

  const png = await openAiGenerateImage(opts.prompt);
  if (!imgbbConfigured()) {
    throw new Error('IMGBB_API_KEY not set on portal');
  }
  const uploaded = await uploadToImgbb(png, { name: `ai-view-${opts.label}` });
  return uploaded.url;
}
