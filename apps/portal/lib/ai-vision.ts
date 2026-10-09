import { aiVisionBackend, aiViewsProvider } from './ai-views-provider';

export type VisionContext = {
  garmentSummary: string;
  dominantColor: string;
  faceDescription: string;
};
import { geminiVisionJson } from './providers/gemini-ai';
import { openAiConfigured, openAiVisionJson } from './openai-images';

const VISION_INSTRUCTION =
  'Return JSON: {"garment_summary":"","dominant_color":"","face_description":""}. Describe garment silhouette/material from image 1. Describe model face traits from image 2 for prompt use only.';

/** Vision step for prompts — follows PORTAL_AI_VISION_PROVIDER or matches image provider. */
export async function describeGarmentAndFace(opts: {
  title: string;
  productUrl: string;
  referenceImage: Buffer;
  /** Model face refs: front, ¾, side, material (deduped). */
  faceImages: Buffer[];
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

  const backend = aiVisionBackend();

  if (backend === 'heuristic') {
    return {
      garmentSummary: opts.title.trim() || 'fashion garment',
      dominantColor: 'match reference product photo',
      faceDescription: opts.faceName.trim() || 'client model face',
    };
  }

  const visionInstruction =
    'Image 1 is the clothing product (flat lay or mannequin). Following images are the same model face from front, ¾, side, and optional skin/material reference. ' +
    VISION_INSTRUCTION;

  if (backend === 'gemini') {
    const vision = await geminiVisionJson({
      instruction: visionInstruction,
      images: [opts.referenceImage, ...opts.faceImages],
    });
    return {
      garmentSummary: String(vision.garment_summary || opts.title || 'fashion garment').trim(),
      dominantColor: String(vision.dominant_color || '').trim(),
      faceDescription: String(vision.face_description || opts.faceName).trim(),
    };
  }

  if (!openAiConfigured()) {
    throw new Error(
      'No vision API — set GEMINI_API_KEY or OPENAI_API_KEY, or use PORTAL_AI_VIEWS_PROVIDER=mock',
    );
  }

  const vision = await openAiVisionJson({
    instruction: visionInstruction,
    images: [opts.referenceImage, ...opts.faceImages],
  });

  return {
    garmentSummary: String(vision.garment_summary || opts.title || 'fashion garment').trim(),
    dominantColor: String(vision.dominant_color || '').trim(),
    faceDescription: String(vision.face_description || opts.faceName).trim(),
  };
}
