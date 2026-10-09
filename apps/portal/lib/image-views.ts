/** Sheet columns for AI product views (Track A). See docs/AI-PRODUCT-VIEWS-PLAN.md */

export const SHEET_COL_GENERATED_FRONT = 'Generated Front URL';
export const SHEET_COL_GENERATED_BACK = 'Generated Back URL';
export const SHEET_COL_GENERATED_MATERIAL = 'Generated Material URL';
export const SHEET_COL_IMAGE_VIEWS_STATUS = 'Image views status';
export const SHEET_COL_MODEL_FACE_ID = 'Model face ID';
/** Flat / mannequin product shot; falls back to Product image URL from scrape. */
export const SHEET_COL_PRODUCT_REFERENCE = 'Product reference URL';
/** One scene or comma list: studio_catalog, outdoor_lifestyle, casual_streetwear, premium_fashion */
export const SHEET_COL_IMAGE_SCENE_PRESET = 'Image scene preset';
/** JSON map of extra scene front/back URLs (non-primary scenes). */
export const SHEET_COL_GENERATED_SCENE_PACK = 'Generated scene URLs';
/** Legacy single-image column — alias of front URL for Photoroom + Shopify upload. */
export const SHEET_COL_GENERATED_IMAGE = 'Generated Image URL';

export const IMAGE_VIEWS_STATUS = {
  PENDING: 'PENDING',
  READY: 'READY',
  PARTIAL: 'PARTIAL',
  FAILED: 'FAILED',
  /** Current Photoroom path: one front image only (A1 sync from n8n). */
  PHOTOROOM_FRONT: 'PHOTOROOM_FRONT',
  /** Reference re-upload / URL stand-in — not real OpenAI views (pipeline testing). */
  MOCK: 'MOCK',
} as const;

export type ImageViewsStatus = (typeof IMAGE_VIEWS_STATUS)[keyof typeof IMAGE_VIEWS_STATUS];

/** Columns cleared on a fresh portal run (not on RETRY preserve). */
export const SHEET_IMAGE_VIEW_OUTPUT_COLUMNS = [
  SHEET_COL_GENERATED_FRONT,
  SHEET_COL_GENERATED_BACK,
  SHEET_COL_GENERATED_MATERIAL,
  SHEET_COL_IMAGE_VIEWS_STATUS,
] as const;

/** Kept on portal RETRY when URLs are reusable (same as legacy Generated Image URL). */
export const SHEET_IMAGE_VIEW_PRESERVE_ON_RETRY = [
  SHEET_COL_GENERATED_IMAGE,
  SHEET_COL_GENERATED_FRONT,
  SHEET_COL_GENERATED_BACK,
  SHEET_COL_GENERATED_MATERIAL,
  SHEET_COL_IMAGE_VIEWS_STATUS,
  SHEET_COL_MODEL_FACE_ID,
] as const;

export function sheetCell(row: Record<string, string | undefined>, col: string): string {
  return String(row[col] ?? '').trim();
}

/** Front URL: explicit column first, then legacy Generated Image URL. */
export function resolveGeneratedFrontUrl(row: Record<string, string | undefined>): string {
  const front = sheetCell(row, SHEET_COL_GENERATED_FRONT);
  if (front) return front;
  return sheetCell(row, SHEET_COL_GENERATED_IMAGE);
}

export function resolveImageViewsStatus(row: Record<string, string | undefined>): string {
  return sheetCell(row, SHEET_COL_IMAGE_VIEWS_STATUS);
}

export function imageViewsSummary(row: Record<string, string | undefined>): {
  status: string;
  frontUrl: string;
  backUrl: string;
  materialUrl: string;
  modelFaceId: string;
  legacyGeneratedImageUrl: string;
} {
  const frontUrl = resolveGeneratedFrontUrl(row);
  return {
    status: resolveImageViewsStatus(row),
    frontUrl,
    backUrl: sheetCell(row, SHEET_COL_GENERATED_BACK),
    materialUrl: sheetCell(row, SHEET_COL_GENERATED_MATERIAL),
    modelFaceId: sheetCell(row, SHEET_COL_MODEL_FACE_ID),
    legacyGeneratedImageUrl: sheetCell(row, SHEET_COL_GENERATED_IMAGE) || frontUrl,
  };
}
