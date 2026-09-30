import type { PortalVariantPresetSnapshot, ProductRecord } from './product-types';

/** Matches n8n `VARIANTS.buildVariantRows` → `source` (`scraped` | `library` | `none`). */
export type VariantBuildSource = 'scrape' | 'portal_preset' | 'none';

export type PortalVariantPreset = {
  variantPresetId: string;
  variantProfile?: string;
  option1Name: string;
  option1Values: string;
  option2Name: string;
  option2Values: string;
  option3Name: string;
  option3Values: string;
};

export function freezePortalVariantPreset(
  product: ProductRecord,
  capturedAt = new Date().toISOString(),
): PortalVariantPresetSnapshot {
  const preset = portalPresetFromProduct(product);
  return {
    ...preset,
    variantProfile: product.variantProfile,
    capturedAt,
  };
}

export type { PortalVariantPresetSnapshot };

export type VariantBuildPlan = {
  source: VariantBuildSource;
  /** Rows sent to Shopify (estimate before n8n run; exact after sheet write). */
  shopifyVariantCount: number;
  scrapedVariantRowCount: number;
  portalPresetComboCount: number;
  portalPreset: PortalVariantPreset;
  summary: string;
};

function parseList(val: string): string[] {
  if (!val) return [];
  return val
    .split(/[,;|/]+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

export function parseScrapedVariantsJson(raw: string): Record<string, unknown>[] {
  if (!raw || raw === '[]') return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((v) => v && typeof v === 'object') as Record<string, unknown>[];
  } catch {
    return [];
  }
}

function scrapedRowIsUsable(v: Record<string, unknown>): boolean {
  const pick = (...keys: string[]) => {
    for (const k of keys) {
      const s = String(v[k] ?? '').trim();
      if (s) return s;
    }
    return '';
  };
  const o1 = pick('option1', 'size', 'title');
  const o2 = pick('option2', 'color');
  const o3 = pick('option3', 'length');
  return Boolean(o1 || o2 || o3);
}

export function portalPresetFromProduct(product: ProductRecord): PortalVariantPreset {
  return {
    variantPresetId: product.variantPresetId,
    option1Name: product.option1Name,
    option1Values: product.option1Values,
    option2Name: product.option2Name,
    option2Values: product.option2Values,
    option3Name: product.option3Name,
    option3Values: product.option3Values,
  };
}

export function estimatePortalPresetComboCount(preset: PortalVariantPreset): number {
  const lists: string[][] = [];
  if (preset.option1Name && preset.option1Values) lists.push(parseList(preset.option1Values));
  if (preset.option2Name && preset.option2Values) lists.push(parseList(preset.option2Values));
  if (preset.option3Name && preset.option3Values) lists.push(parseList(preset.option3Values));
  if (lists.length === 0) return 0;
  return lists.reduce((acc, list) => acc * list.length, 1);
}

const REST_MAX_VARIANTS = 100;

export function normalizeVariantBuildSource(raw: string | null | undefined): VariantBuildSource | '' {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return '';
  if (s === 'scraped' || s === 'scrape') return 'scrape';
  if (s === 'library' || s === 'portal_preset' || s === 'portal-preset' || s === 'preset') {
    return 'portal_preset';
  }
  if (s === 'none') return 'none';
  return '';
}

export function resolveVariantBuildPlan(product: ProductRecord): VariantBuildPlan {
  const portalPreset = portalPresetFromProduct(product);
  const scraped = parseScrapedVariantsJson(String(product.scrapedVariants ?? ''));
  const usableScraped = scraped.filter(scrapedRowIsUsable);
  const portalPresetComboCount = estimatePortalPresetComboCount(portalPreset);

  if (usableScraped.length > 0) {
    const count = Math.min(REST_MAX_VARIANTS, usableScraped.length);
    return {
      source: 'scrape',
      shopifyVariantCount: count,
      scrapedVariantRowCount: usableScraped.length,
      portalPresetComboCount,
      portalPreset,
      summary: `Shopify build uses scrape matrix (${usableScraped.length} rows${usableScraped.length > REST_MAX_VARIANTS ? `, capped to ${REST_MAX_VARIANTS}` : ''}). Portal preset (${portalPreset.variantPresetId || '—'}) is on the sheet for fallback.`,
    };
  }

  if (portalPresetComboCount > 0) {
    const count = Math.min(REST_MAX_VARIANTS, portalPresetComboCount);
    return {
      source: 'portal_preset',
      shopifyVariantCount: count,
      scrapedVariantRowCount: 0,
      portalPresetComboCount,
      portalPreset,
      summary: `Shopify build uses portal preset ${portalPreset.variantPresetId || '(Option columns)'} (${portalPresetComboCount} combos${portalPresetComboCount > REST_MAX_VARIANTS ? `, capped to ${REST_MAX_VARIANTS}` : ''}). Scrape matrix empty or unusable.`,
    };
  }

  return {
    source: 'none',
    shopifyVariantCount: 1,
    scrapedVariantRowCount: 0,
    portalPresetComboCount: 0,
    portalPreset,
    summary: 'Shopify build falls back to a single variant (no scrape matrix and no portal Option 1/2/3 grid).',
  };
}

/** Attach provenance fields for Product tab, history snapshots, and analytics. */
export function enrichProductVariantProvenance(product: ProductRecord): ProductRecord {
  const plan = resolveVariantBuildPlan(product);
  const fromSheet = normalizeVariantBuildSource(product.variantBuildSource);
  const source = fromSheet || plan.source;
  const countFromSheet =
    product.variantBuildCount != null && Number.isFinite(product.variantBuildCount)
      ? product.variantBuildCount
      : null;

  return {
    ...product,
    variantBuildSource: source,
    variantBuildCount: countFromSheet ?? plan.shopifyVariantCount,
    scrapedVariantRowCount: plan.scrapedVariantRowCount,
    portalPresetComboCount: plan.portalPresetComboCount,
    variantBuildSummary: product.variantBuildSummary || plan.summary,
  };
}

export function variantBuildSourceLabel(source: VariantBuildSource | string): string {
  switch (source) {
    case 'scrape':
      return 'Scrape matrix';
    case 'portal_preset':
      return 'Portal preset';
    case 'none':
      return 'Single variant';
    default:
      return 'Unknown';
  }
}
