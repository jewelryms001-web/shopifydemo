import { aiViewsProvider } from './ai-views-provider';
import { openAiConfigured, openAiVisionJson } from './openai-images';

export type VisionContext = {
  garmentSummary: string;
  dominantColor: string;
  faceDescription: string;
};

/** Vision step for prompts — OpenAI or cheap heuristics in mock mode. */
export async function describeGarmentAndFace(opts: {
  title: string;
  productUrl: string;
  referenceImage: Buffer;
  faceImage: Buffer;
  faceName: string;
}): Promise<VisionContext> {
  if (aiViewsProvider() === 'mock') {
    const title = opts.title.trim() || 'fashion garment';
    return {
      garmentSummary: title.slice(0, 200),
      dominantColor: 'match reference product photo',
      faceDescription: opts.faceName.trim() || 'client model face',
    };
  }

  if (!openAiConfigured()) {
    throw new Error('OPENAI_API_KEY not set — use PORTAL_AI_VIEWS_PROVIDER=mock for free pipeline tests');
  }

  const vision = await openAiVisionJson({
    instruction:
      'Return JSON: {"garment_summary":"","dominant_color":"","face_description":""}. Describe garment silhouette/material from image 1. Describe model face traits from image 2 for prompt use only.',
    images: [opts.referenceImage, opts.faceImage],
  });

  return {
    garmentSummary: String(vision.garment_summary || opts.title || 'fashion garment').trim(),
    dominantColor: String(vision.dominant_color || '').trim(),
    faceDescription: String(vision.face_description || opts.faceName).trim(),
  };
}
