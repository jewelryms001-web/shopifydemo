/** Scene presets for AI product + model shoots. See docs/AI-PRODUCT-VIEWS-PLAN.md */

export const VIEW_SCENE_IDS = [
  'studio_catalog',
  'outdoor_lifestyle',
  'casual_streetwear',
  'premium_fashion',
] as const;

export type ViewSceneId = (typeof VIEW_SCENE_IDS)[number];

export const VIEW_SCENE_LABELS: Record<ViewSceneId, string> = {
  studio_catalog: 'Studio catalog',
  outdoor_lifestyle: 'Outdoor lifestyle',
  casual_streetwear: 'Casual streetwear',
  premium_fashion: 'Premium fashion shoot',
};

const SCENE_ALIASES: Record<string, ViewSceneId> = {
  studio: 'studio_catalog',
  studio_catalog: 'studio_catalog',
  catalog: 'studio_catalog',
  outdoor: 'outdoor_lifestyle',
  outdoor_lifestyle: 'outdoor_lifestyle',
  lifestyle: 'outdoor_lifestyle',
  street: 'casual_streetwear',
  streetwear: 'casual_streetwear',
  casual_streetwear: 'casual_streetwear',
  premium: 'premium_fashion',
  premium_fashion: 'premium_fashion',
  fashion: 'premium_fashion',
};

export function parseViewSceneId(raw: string | undefined | null): ViewSceneId | null {
  const key = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_');
  return SCENE_ALIASES[key] ?? null;
}

/** Comma-separated sheet cell or env → ordered unique scenes. */
export function parseViewSceneList(raw: string | undefined | null): ViewSceneId[] {
  const parts = String(raw ?? '')
    .split(/[,;|]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const out: ViewSceneId[] = [];
  for (const p of parts) {
    const id = parseViewSceneId(p);
    if (id && !out.includes(id)) out.push(id);
  }
  return out;
}

export function defaultScenesForRun(): ViewSceneId[] {
  const fromEnv = parseViewSceneList(process.env.PORTAL_AI_SCENES);
  if (fromEnv.length) return fromEnv;
  return ['studio_catalog'];
}

export function sceneBackgroundPrompt(scene: ViewSceneId): string {
  switch (scene) {
    case 'studio_catalog':
      return 'Clean e-commerce studio: soft grey seamless backdrop, even lighting, catalog pose.';
    case 'outdoor_lifestyle':
      return 'Outdoor lifestyle: natural daylight, park or urban greenery, relaxed authentic mood.';
    case 'casual_streetwear':
      return 'Casual streetwear: city sidewalk, golden hour, editorial street style energy.';
    case 'premium_fashion':
      return 'Premium fashion shoot: high-end studio or minimalist architecture, dramatic soft light, Vogue-style.';
    default:
      return 'Professional fashion photography.';
  }
}

/** Locked across every frame in a run. */
export function consistencyPromptBlock(opts: {
  faceName: string;
  garmentSummary: string;
  color: string;
  brandNote?: string;
}): string {
  const brand = opts.brandNote?.trim()
    ? `Brand / logo rule: ${opts.brandNote}. `
    : 'Do not invent competitor logos or watermarks. ';
  return (
    `CRITICAL consistency: Same person as reference face set (${opts.faceName}). ` +
    `Same garment design, cut, ${opts.color || 'colours'}, patterns, and fabric as product reference. ` +
    `${brand}` +
    'New photograph — do not copy-paste reference pixels. Photorealistic.'
  );
}
