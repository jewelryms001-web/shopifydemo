import { downloadImageBuffer } from './download-image';
import {
  IMAGE_VIEWS_STATUS,
  resolveGeneratedFrontUrl,
  SHEET_COL_GENERATED_BACK,
  SHEET_COL_GENERATED_IMAGE,
  SHEET_COL_GENERATED_MATERIAL,
  SHEET_COL_GENERATED_SCENE_PACK,
  SHEET_COL_IMAGE_SCENE_PRESET,
  SHEET_COL_IMAGE_VIEWS_STATUS,
  SHEET_COL_MODEL_FACE_ID,
  SHEET_COL_PRODUCT_REFERENCE,
  sheetCell,
} from './image-views';
import { generateViewImage, isStoredViewUrl } from './ai-image-gen';
import { describeGarmentAndFace } from './ai-vision';
import { aiProductViewsConfigured, aiViewsProvider } from './ai-views-provider';
import { modelFaceReferenceUrls } from './model-face-refs';
import type { ModelFaceAudience } from './model-face-audience';
import { parseModelFaceAudience } from './model-face-audience';
import { getModelFaceById, resolveModelFaceForRun } from './model-faces-pg';
import {
  consistencyPromptBlock,
  defaultScenesForRun,
  parseViewSceneList,
  sceneBackgroundPrompt,
  type ViewSceneId,
} from './view-scenes';

export type ProductViewKind = 'front' | 'back' | 'material';

export type SceneViewUrls = { front: string; back: string };

export type GeneratedViewUrls = {
  frontUrl: string;
  backUrl: string;
  materialUrl: string;
  scenePack: Partial<Record<ViewSceneId, SceneViewUrls>>;
  status: string;
  errors: string[];
  skipped: string[];
  modelFaceId: string;
  modelFaceName: string;
  scenesUsed: ViewSceneId[];
};

export function aiProductViewsEnabled(): boolean {
  return aiProductViewsConfigured();
}

function isReusableView(url: string) {
  return isStoredViewUrl(url);
}

function buildViewPrompts(ctx: {
  garmentSummary: string;
  color: string;
  title: string;
  faceNote: string;
  scene: ViewSceneId;
  consistency: string;
}) {
  const setting = sceneBackgroundPrompt(ctx.scene);
  const base = `${ctx.consistency} Garment: ${ctx.garmentSummary}. Colour: ${ctx.color || 'match reference'}. Title hint: ${ctx.title}. ${setting}`;
  return {
    front: `${base} Front view — full torso, model wearing the garment. ${ctx.faceNote} Neutral catalog pose.`,
    back: `${base} Back view — same model and garment, turned away, show back neckline, sleeves, hem. Face not visible.`,
    material: `${base} Tight macro crop of fabric texture only — no face, match weave/knit/denim from product reference.`,
  };
}

function resolveScenesForRow(row: Record<string, string>): ViewSceneId[] {
  const fromSheet = parseViewSceneList(sheetCell(row, SHEET_COL_IMAGE_SCENE_PRESET));
  if (fromSheet.length) return fromSheet;
  return defaultScenesForRun();
}

function primaryScene(scenes: ViewSceneId[]): ViewSceneId {
  if (scenes.includes('studio_catalog')) return 'studio_catalog';
  return scenes[0];
}

export async function generateProductViewsForSheetRow(
  row: Record<string, string>,
  opts?: { force?: boolean },
): Promise<GeneratedViewUrls> {
  if (!aiProductViewsEnabled()) {
    throw new Error(
      'AI views disabled — set PORTAL_AI_VIEWS_PROVIDER and provider API key + IMGBB_API_KEY',
    );
  }
  const mockMode = aiViewsProvider() === 'mock';
  const scenes = resolveScenesForRow(row);
  const primary = primaryScene(scenes);

  const productUrl = sheetCell(row, 'Product URL');
  const referenceUrl =
    sheetCell(row, SHEET_COL_PRODUCT_REFERENCE) || sheetCell(row, 'Product image URL');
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
    scenePack: {},
    status: IMAGE_VIEWS_STATUS.PENDING,
    errors: [],
    skipped: [],
    modelFaceId: modelFaceId,
    modelFaceName: '',
    scenesUsed: scenes,
  };

  if (!referenceUrl) {
    out.status = `${IMAGE_VIEWS_STATUS.FAILED}:NO_REFERENCE_IMAGE`;
    out.errors.push('Add Product reference URL (flat/mannequin) or Product image URL on sheet');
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
    out.errors.push('Add a model face on Connect (front photo only — ¾/side/skin URLs optional)');
    return out;
  }
  out.modelFaceId = face.id;
  out.modelFaceName = face.name;

  const reuse = !opts?.force;
  const skipPrimaryFront = reuse && isReusableView(existingFront);
  const skipPrimaryBack = reuse && isReusableView(existingBack);
  const skipMaterial = reuse && isReusableView(existingMaterial);

  if (skipPrimaryFront && skipPrimaryBack && skipMaterial && scenes.length === 1) {
    out.status = sheetCell(row, SHEET_COL_IMAGE_VIEWS_STATUS) || IMAGE_VIEWS_STATUS.READY;
    return out;
  }

  const { buffer: refBuf } = await downloadImageBuffer(referenceUrl);
  const faceUrls = modelFaceReferenceUrls(face);
  const faceBuffers: Buffer[] = [];
  for (const u of faceUrls) {
    try {
      const { buffer } = await downloadImageBuffer(u);
      faceBuffers.push(buffer);
    } catch (e) {
      out.errors.push(`face-ref: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  if (faceBuffers.length === 0) {
    out.status = `${IMAGE_VIEWS_STATUS.FAILED}:NO_FACE_IMAGE`;
    out.errors.push('Could not download any model face reference URLs');
    return out;
  }

  const vision = await describeGarmentAndFace({
    title: title || productUrl,
    productUrl,
    referenceImage: refBuf,
    faceImages: faceBuffers,
    faceName: face.name,
  });

  const consistency = consistencyPromptBlock({
    faceName: face.name,
    garmentSummary: vision.garmentSummary,
    color: vision.dominantColor,
  });
  const faceNote = `Use uploaded model identity (${vision.faceDescription}). Match face from front/¾/side references on front views only.`;

  let materialDone = skipMaterial;

  for (const scene of scenes) {
    const prompts = buildViewPrompts({
      garmentSummary: vision.garmentSummary,
      color: vision.dominantColor,
      title: title || productUrl,
      faceNote,
      scene,
      consistency,
    });

    const isPrimary = scene === primary;
    const sceneUrls: SceneViewUrls = { front: '', back: '' };

    if (!(isPrimary && skipPrimaryFront)) {
      try {
        const url = await generateViewImage({
          prompt: prompts.front,
          label: `${scene}-front`,
          mockSourceBytes: mockMode ? refBuf : undefined,
          mockFallbackUrl: mockMode ? referenceUrl : undefined,
          referenceImageBytes: faceBuffers[0] || refBuf,
        });
        sceneUrls.front = url;
        if (isPrimary) out.frontUrl = url;
      } catch (e) {
        out.errors.push(`${scene}/front: ${e instanceof Error ? e.message : String(e)}`);
      }
    } else if (isPrimary) {
      sceneUrls.front = out.frontUrl;
    }

    if (!(isPrimary && skipPrimaryBack)) {
      try {
        const url = await generateViewImage({
          prompt: prompts.back,
          label: `${scene}-back`,
          mockSourceBytes: mockMode ? refBuf : undefined,
          mockFallbackUrl: mockMode ? referenceUrl : undefined,
          referenceImageBytes: refBuf,
        });
        sceneUrls.back = url;
        if (isPrimary) out.backUrl = url;
      } catch (e) {
        out.errors.push(`${scene}/back: ${e instanceof Error ? e.message : String(e)}`);
      }
    } else if (isPrimary) {
      sceneUrls.back = out.backUrl;
    }

    if (sceneUrls.front || sceneUrls.back) {
      out.scenePack[scene] = sceneUrls;
    }

    if (!materialDone) {
      try {
        const url = await generateViewImage({
          prompt: prompts.material,
          label: 'material',
          mockSourceBytes: mockMode ? refBuf : undefined,
          mockFallbackUrl: mockMode ? referenceUrl : undefined,
          referenceImageBytes: refBuf,
        });
        out.materialUrl = url;
        materialDone = true;
      } catch (e) {
        out.errors.push(`material: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  }

  const haveFront = isReusableView(out.frontUrl);
  const haveBack = isReusableView(out.backUrl);
  const haveMat = isReusableView(out.materialUrl);

  if (haveFront && haveBack && haveMat) {
    out.status = mockMode ? IMAGE_VIEWS_STATUS.MOCK : IMAGE_VIEWS_STATUS.READY;
  } else if (haveFront || haveBack || haveMat) {
    out.status = mockMode ? IMAGE_VIEWS_STATUS.MOCK : IMAGE_VIEWS_STATUS.PARTIAL;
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
  if (Object.keys(views.scenePack).length > 0) {
    patch[SHEET_COL_GENERATED_SCENE_PACK] = JSON.stringify(views.scenePack);
  }
  if (views.scenesUsed.length) {
    patch[SHEET_COL_IMAGE_SCENE_PRESET] = views.scenesUsed.join(', ');
  }
  return patch;
}
