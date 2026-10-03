import { downloadImageBuffer } from './download-image';
import {
  IMAGE_VIEWS_STATUS,
  resolveGeneratedFrontUrl,
  SHEET_COL_GENERATED_BACK,
  SHEET_COL_GENERATED_IMAGE,
  SHEET_COL_GENERATED_MATERIAL,
  SHEET_COL_IMAGE_VIEWS_STATUS,
  SHEET_COL_MODEL_FACE_ID,
  sheetCell,
} from './image-views';
import { uploadToImgbb, imgbbConfigured } from './imgbb';
import type { ModelFaceAudience } from './model-face-audience';
import { parseModelFaceAudience } from './model-face-audience';
import { getModelFaceById, resolveModelFaceForRun } from './model-faces-pg';
import { openAiGenerateImage, openAiVisionJson, openAiConfigured } from './openai-images';

export type ProductViewKind = 'front' | 'back' | 'material';

export type GeneratedViewUrls = {
  frontUrl: string;
  backUrl: string;
  materialUrl: string;
  status: string;
  errors: string[];
  skipped: ProductViewKind[];
  modelFaceId: string;
};

export function aiProductViewsEnabled(): boolean {
  if (process.env.PORTAL_AI_VIEWS_ENABLED === 'false') return false;
  return openAiConfigured() && imgbbConfigured();
}

function isReusableImgbb(url: string) {
  const u = url.trim();
  return /^https?:\/\//i.test(u) && (/\bibb\.co\b/i.test(u) || /\bimgbb\.com\b/i.test(u));
}

function buildPrompts(ctx: {
  garmentSummary: string;
  color: string;
  title: string;
  faceNote: string;
}) {
  const base = `New studio photograph for a UK fashion e-commerce listing. Garment: ${ctx.garmentSummary}. Colour: ${ctx.color || 'match reference'}. Product title hint: ${ctx.title}. Do NOT copy competitor logos, watermarks, or brand text. Plain light grey studio background. Photorealistic.`;
  return {
    front: `${base} Front view — full torso, model wearing the garment. ${ctx.faceNote} Neutral pose, arms relaxed. No duplicate of reference pixels — new photo inspired by cut and colour only.`,
    back: `${base} Back view — same model and garment, turned away from camera, show back neckline, sleeves, and hem. Face not visible.`,
    material: `${base} Tight macro crop of fabric texture only — no face, no full garment, show weave/knit/denim detail.`,
  };
}

async function generateOneView(prompt: string, label: string): Promise<string> {
  const png = await openAiGenerateImage(prompt);
  const uploaded = await uploadToImgbb(png, { name: `ai-view-${label}` });
  return uploaded.url;
}

export async function generateProductViewsForSheetRow(
  row: Record<string, string>,
  opts?: { force?: boolean },
): Promise<GeneratedViewUrls> {
  if (!aiProductViewsEnabled()) {
    throw new Error('AI views disabled — set OPENAI_API_KEY, IMGBB_API_KEY, PORTAL_AI_VIEWS_ENABLED');
  }

  const productUrl = sheetCell(row, 'Product URL');
  const referenceUrl = sheetCell(row, 'Product image URL');
  const title = sheetCell(row, 'Title') || sheetCell(row, 'Source Title');
  const modelFaceId = sheetCell(row, SHEET_COL_MODEL_FACE_ID);

  const existingFront =
    sheetCell(row, 'Generated Front URL') || resolveGeneratedFrontUrl(row);
  const existingBack = sheetCell(row, SHEET_COL_GENERATED_BACK);
  const existingMaterial = sheetCell(row, SHEET_COL_GENERATED_MATERIAL);

  const out: GeneratedViewUrls = {
    frontUrl: existingFront,
    backUrl: existingBack,
    materialUrl: existingMaterial,
    status: IMAGE_VIEWS_STATUS.PENDING,
    errors: [],
    skipped: [],
    modelFaceId: modelFaceId,
  };

  if (!referenceUrl) {
    out.status = `${IMAGE_VIEWS_STATUS.FAILED}:NO_REFERENCE_IMAGE`;
    out.errors.push('No Product image URL on sheet row');
    return out;
  }

  const audienceHint =
    parseModelFaceAudience(sheetCell(row, 'Target audience')) ||
    (() => {
      const c = sheetCell(row, 'Product category').toLowerCase();
      if (c.startsWith('women')) return 'women' as ModelFaceAudience;
      if (c.startsWith('men')) return 'men' as ModelFaceAudience;
      if (c.startsWith('kids')) return 'kids' as ModelFaceAudience;
      return null;
    })();

  const face = modelFaceId
    ? await getModelFaceById(modelFaceId)
    : await resolveModelFaceForRun({ modelFaceId: null, audience: audienceHint });
  if (!face) {
    out.status = `${IMAGE_VIEWS_STATUS.FAILED}:NO_MODEL_FACE`;
    out.errors.push('No Model face ID and no default face in Connect tab');
    return out;
  }
  out.modelFaceId = face.id;

  const reuse = !opts?.force;
  if (reuse && isReusableImgbb(existingFront)) out.skipped.push('front');
  if (reuse && isReusableImgbb(existingBack)) out.skipped.push('back');
  if (reuse && isReusableImgbb(existingMaterial)) out.skipped.push('material');
  if (out.skipped.length === 3) {
    out.status = sheetCell(row, SHEET_COL_IMAGE_VIEWS_STATUS) || IMAGE_VIEWS_STATUS.READY;
    return out;
  }

  const { buffer: refBuf } = await downloadImageBuffer(referenceUrl);
  const { buffer: faceBuf } = await downloadImageBuffer(face.imgbbDisplayUrl);

  const vision = await openAiVisionJson({
    instruction:
      'Return JSON: {"garment_summary":"","dominant_color":"","face_description":""}. Describe garment silhouette/material from image 1. Describe model face traits from image 2 for prompt use only.',
    images: [refBuf, faceBuf],
  });

  const garmentSummary = String(vision.garment_summary || title || 'fashion garment').trim();
  const color = String(vision.dominant_color || '').trim();
  const faceNote = `Model face identity: ${String(vision.face_description || face.name).trim()}. Use this face on front view only.`;

  const prompts = buildPrompts({
    garmentSummary,
    color,
    title: title || productUrl,
    faceNote,
  });

  const tasks: { kind: ProductViewKind; prompt: string }[] = [];
  if (!out.skipped.includes('front')) tasks.push({ kind: 'front', prompt: prompts.front });
  if (!out.skipped.includes('back')) tasks.push({ kind: 'back', prompt: prompts.back });
  if (!out.skipped.includes('material')) tasks.push({ kind: 'material', prompt: prompts.material });

  await Promise.all(
    tasks.map(async ({ kind, prompt }) => {
      try {
        const url = await generateOneView(prompt, kind);
        if (kind === 'front') out.frontUrl = url;
        if (kind === 'back') out.backUrl = url;
        if (kind === 'material') out.materialUrl = url;
      } catch (e) {
        out.errors.push(`${kind}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }),
  );

  const haveFront = isReusableImgbb(out.frontUrl);
  const haveBack = isReusableImgbb(out.backUrl);
  const haveMat = isReusableImgbb(out.materialUrl);

  if (haveFront && haveBack && haveMat) {
    out.status = IMAGE_VIEWS_STATUS.READY;
  } else if (haveFront || haveBack || haveMat) {
    out.status = IMAGE_VIEWS_STATUS.PARTIAL;
  } else {
    out.status = `${IMAGE_VIEWS_STATUS.FAILED}:${out.errors[0]?.slice(0, 80) || 'GENERATION'}`;
  }

  return out;
}

export function sheetPatchFromGeneratedViews(
  views: GeneratedViewUrls,
  modelFaceId: string,
): Record<string, string> {
  const patch: Record<string, string> = {
    [SHEET_COL_IMAGE_VIEWS_STATUS]: views.status,
    [SHEET_COL_MODEL_FACE_ID]: modelFaceId,
  };
  if (views.frontUrl) {
    patch['Generated Front URL'] = views.frontUrl;
    patch[SHEET_COL_GENERATED_IMAGE] = views.frontUrl;
  }
  if (views.backUrl) patch[SHEET_COL_GENERATED_BACK] = views.backUrl;
  if (views.materialUrl) patch[SHEET_COL_GENERATED_MATERIAL] = views.materialUrl;
  return patch;
}
