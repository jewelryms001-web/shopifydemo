/** Model face library sections (Connect tab + run picker). */
export type ModelFaceAudience = 'men' | 'women' | 'kids' | 'unisex';

export const MODEL_FACE_AUDIENCES: readonly ModelFaceAudience[] = [
  'men',
  'women',
  'kids',
  'unisex',
] as const;

export const MODEL_FACE_AUDIENCE_LABELS: Record<ModelFaceAudience, string> = {
  men: 'Men',
  women: 'Women',
  kids: 'Kids',
  unisex: 'Unisex',
};

export function parseModelFaceAudience(value: unknown): ModelFaceAudience | null {
  const v = String(value ?? '').trim().toLowerCase();
  if ((MODEL_FACE_AUDIENCES as readonly string[]).includes(v)) return v as ModelFaceAudience;
  return null;
}
