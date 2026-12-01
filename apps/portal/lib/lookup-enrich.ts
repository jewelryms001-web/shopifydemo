import fs from 'node:fs';
import path from 'node:path';
import { csvToRecords } from './csv-parse';
import { getPrisma } from './prisma';
import {
  detectGenderFromUrl,
  type AudienceGender,
} from './audience-gender';
import {
  describeTaxonomyGid,
  suggestTaxonomyFromIndex,
  taxonomyGidAllowedForAudience,
} from './taxonomy-suggest';
import { normalizeProductUrl } from './sheet-to-product';
import { resolveEverlaneSlugHints } from './everlane-slug-hints';
import { universalStandardCopyFacts } from './universal-standard-copy-facts';
import { retailerCopyFacts } from './retailer-copy-facts';
import {
  normalizeDisclosureRows,
  normalizePromptRows,
  normalizeVariantRows,
  normalizeVendorRows,
  disclosuresUsable,
  promptsUsable,
  variantsUsable,
  vendorsUsable,
} from './lookup-row-normalize';

export { detectGenderFromUrl } from './audience-gender';
export type { AudienceGender, AudienceChoice } from './audience-gender';

export type SheetEnrichment = Record<string, string>;

let cache: {
  vendors: Record<string, string>[];
  productTypes: Record<string, string>[];
  collections: Record<string, string>[];
  prompts: Record<string, string>[];
  variants: Record<string, string>[];
  taxonomyKeywords: Record<string, string>;
  disclosures: Record<string, string>[];
} | null = null;

let cacheSource: 'db' | 'csv' = 'csv';

export type LookupEnrichOpts = {
  /** Shopify product.json vendor when domain map has no row. */
  pageVendor?: string;
  /** Used when keyword rules use match_where=title (e.g. after partial scrape). */
  title?: string;
  description?: string;
  /** Shopify `product_type` from scrape (e.g. Dresses vs Skirts) — used when URL slug disagrees. */
  storeProductType?: string;
  /** When URL has no /men/ /women/ /kids/, portal sends manual audience for lookups. */
  audienceGender?: AudienceGender;
};

/**
 * When the URL slug says skirt/dress but the competitor title or Shopify product_type says the other,
 * trust title + store type (e.g. `/ponte-skirt-…` with title "Midi Ponte Dress" or product_type Dresses).
 */
export function reconcileDressSkirtCategory(
  url: string,
  productCategory: string,
  title = '',
  storeProductType = '',
): { category: string; note?: string } {
  const cat = String(productCategory || '').trim();
  if (!cat) return { category: cat };
  const u = url.toLowerCase();
  const t = title.toLowerCase();
  const store = String(storeProductType || '').toLowerCase();
  const women =
    cat.toLowerCase().startsWith('women') ||
    /\/women|womens[-_]/.test(u) ||
    !cat.toLowerCase().startsWith('men');

  const urlSkirt = /\bskirt\b/.test(u);
  const urlDress = /(?:^|\/|-)dress(?:es)?(?:-|\/|\?|$)/.test(u);
  const titleSkirt = /\bskirt\b/.test(t);
  const titleDress = /\bdress(?:es)?\b/.test(t) && !/\bskirt\b/.test(t);
  const storeDress = /\bdresses?\b/.test(store) && !/\bskirts?\b/.test(store);
  const storeSkirt = /\bskirts?\b/.test(store) && !/\bdresses?\b/.test(store);
  const catIsDress = /\bdress/.test(cat.toLowerCase());
  const catIsSkirt = /\bskirt/.test(cat.toLowerCase());

  if (women && urlSkirt && !titleSkirt && (titleDress || storeDress) && !catIsDress) {
    return {
      category: 'Women > Dresses > Casual',
      note: 'URL slug says skirt; title or store product_type says dress — using dress routing.',
    };
  }
  if (women && (urlDress || catIsDress) && titleSkirt && !titleDress && !storeDress && !catIsSkirt) {
    return {
      category: 'Women > Skirts > Casual',
      note: 'URL or category said dress; competitor title says skirt — using skirt routing.',
    };
  }
  if (women && urlSkirt && storeSkirt && titleDress && !titleSkirt) {
    return {
      category: 'Women > Dresses > Casual',
      note: 'Manual title says dress while URL/store say skirt — title override for lookups.',
    };
  }
  return { category: cat };
}

export type EnrichmentMatchTrace = {
  lookupSource: 'db' | 'csv';
  urlGender: 'men' | 'women' | 'kids' | null;
  detectedFromUrl: AudienceGender | null;
  audienceGender: AudienceGender | null;
  genderAmbiguous: boolean;
  audienceSource: 'url' | 'manual' | 'unset';
  searchText: string;
  taxonomySearchText: string;
  vendor: { domain: string; vendor: string } | null;
  productTypeRule: Record<string, string> | null;
  usedUrlCategoryHint: boolean;
  collectionRule: Record<string, string> | null;
  variantPresetId: string;
  promptId: string;
  shopifyCategoryGid: string;
  shopifyCategoryName: string;
  shopifyCategoryPath: string;
  taxonomySource: 'keyword' | 'index' | '';
  taxonomyIndexScore: number | null;
  disclosurePresetId: string;
  everlaneSlugTokens: string[];
  urlHintReason: string;
  ruleKeywordInUrl: string;
  ruleKeywordInTitle: string;
  categoryFromDescription: boolean;
  garmentReconcileNote?: string;
};

export const LOOKUP_DATASET_LABELS: Record<string, string> = {
  vendor_domain: 'Vendor (domain → name)',
  product_type: 'Product type (keyword → Type, variants, taxonomy)',
  collection: 'Collection (keyword → handle)',
  prompt_library: 'AI prompts (Prompt ID → copy rules)',
  variant_library: 'Variant presets (sizes / colors)',
  taxonomy_keywords: 'Taxonomy keywords → Shopify category GID',
  disclosure_library: 'Disclosures (care/fit → Shopify metafield custom.disclosures)',
};

export const LOOKUP_DATASET_IDS = [
  'vendor_domain',
  'product_type',
  'collection',
  'prompt_library',
  'variant_library',
  'taxonomy_keywords',
  'disclosure_library',
] as const;

export type LookupDatasetId = (typeof LOOKUP_DATASET_IDS)[number];

export {
  PORTAL_LOOKUP_CRITICAL_KEYS,
  PORTAL_LOOKUP_WRITE_KEYS,
} from './lookup-preview-fields';

import { PORTAL_LOOKUP_CRITICAL_KEYS, PORTAL_LOOKUP_WRITE_KEYS } from './lookup-preview-fields';

export function pickLookupWriteColumns(
  enrichment: Record<string, string>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of PORTAL_LOOKUP_WRITE_KEYS) {
    const v = String(enrichment[k] ?? '').trim();
    if (v) out[k] = v;
  }
  return out;
}

/** Full sheet lookup write preview — includes empty keys so gaps are visible. */
export function buildSheetWritePreview(enrichment: Record<string, string>): {
  sheetWritePreview: Record<string, string>;
  missingKeys: string[];
  missingCriticalKeys: string[];
} {
  const sheetWritePreview: Record<string, string> = {};
  const missingKeys: string[] = [];
  for (const k of PORTAL_LOOKUP_WRITE_KEYS) {
    const v = String(enrichment[k] ?? enrichment[k === 'Product category' ? 'Type' : ''] ?? '').trim();
    sheetWritePreview[k] = v;
    if (!v) missingKeys.push(k);
  }
  const missingCriticalKeys = PORTAL_LOOKUP_CRITICAL_KEYS.filter(
    (k) => !String(sheetWritePreview[k] ?? '').trim(),
  );
  return { sheetWritePreview, missingKeys, missingCriticalKeys };
}

export function getLookupCacheSource() {
  return cacheSource;
}

function dataDir() {
  const candidates = [
    process.env.PORTAL_LOOKUP_DIR,
    path.join(process.cwd(), 'data'),
    path.join(process.cwd(), 'lookup'),
    path.join(process.cwd(), '..', '..', 'lookup'),
    path.join(process.cwd(), '..', '..'),
  ].filter(Boolean) as string[];

  for (const base of candidates) {
    const vendorPath = path.join(base, 'lookup-vendor-domain-map.csv');
    const vendorAlt = path.join(base, 'data', 'lookup-vendor-domain-map.csv');
    if (fs.existsSync(vendorPath)) return base;
    if (fs.existsSync(vendorAlt)) return path.join(base, 'data');
  }
  return path.join(process.cwd(), 'data');
}

function readCsv(name: string): Record<string, string>[] {
  const dir = dataDir();
  const filePath = path.join(dir, name);
  if (!fs.existsSync(filePath)) return [];
  return csvToRecords(fs.readFileSync(filePath, 'utf8'));
}

/** Sheet tab CSVs live in repo root and `apps/portal/data/`, not only `lookup/`. */
function readSheetTabCsv(name: string): Record<string, string>[] {
  const bases = [
    path.join(process.cwd(), 'apps', 'portal', 'data'),
    process.cwd(),
    dataDir(),
    path.join(process.cwd(), '..', '..'),
  ];
  for (const base of bases) {
    const filePath = path.join(base, name);
    if (fs.existsSync(filePath)) return csvToRecords(fs.readFileSync(filePath, 'utf8'));
  }
  return [];
}

function loadTaxonomyKeywords(): Record<string, string> {
  const dir = dataDir();
  const filePath = path.join(dir, 'shopify-taxonomy-gids.json');
  if (!fs.existsSync(filePath)) return {};
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as {
      keywords?: Record<string, string>;
    };
    return raw.keywords || {};
  } catch {
    return {};
  }
}

function loadLookupTablesFromCsv() {
  return {
    vendors: normalizeVendorRows(readCsv('lookup-vendor-domain-map.csv')),
    productTypes: readCsv('lookup-product-type-map.csv'),
    collections: readCsv('lookup-collection-map.csv'),
    prompts: normalizePromptRows(readSheetTabCsv('sheet-prompt-library.csv')),
    variants: normalizeVariantRows(readSheetTabCsv('sheet-variant-library.csv')),
    taxonomyKeywords: loadTaxonomyKeywords(),
    disclosures: normalizeDisclosureRows(readSheetTabCsv('sheet-disclosure-library.csv')),
  };
}

async function loadLookupTablesFromDb() {
  const prisma = getPrisma();
  if (!prisma) return null;
  try {
    const datasets = await prisma.lookupDataset.findMany();
    if (datasets.length === 0) return null;
    const byId = Object.fromEntries(datasets.map((d) => [d.id, d.rows_json]));
    const asRows = (id: string) => {
      const raw = byId[id];
      return Array.isArray(raw) ? (raw as Record<string, string>[]) : [];
    };
    const taxonomyRaw = byId.taxonomy_keywords;
    const taxonomyKeywords =
      taxonomyRaw && typeof taxonomyRaw === 'object' && !Array.isArray(taxonomyRaw)
        ? (taxonomyRaw as Record<string, string>)
        : loadTaxonomyKeywords();
    const csv = loadLookupTablesFromCsv();

    let vendors = normalizeVendorRows(asRows('vendor_domain'));
    if (!vendorsUsable(vendors)) vendors = csv.vendors;

    let prompts = normalizePromptRows(asRows('prompt_library'));
    const outerwearPrompt = prompts.find(
      (p) => (p.prompt_id || '') === 'womens-outerwear-qa90',
    );
    const staleOuterwearPrompt =
      outerwearPrompt &&
      !String(outerwearPrompt['Prompt Title'] || '').includes('coat/blazer');
    if (!promptsUsable(prompts) || staleOuterwearPrompt) prompts = csv.prompts;

    let variants = normalizeVariantRows(asRows('variant_library'));
    if (
      !variantsUsable(variants) ||
      !variants.some((v) => (v.preset_id || '') === 'uk-outerwear') ||
      !variants.some((v) => (v.preset_id || '') === 'uk-trousers') ||
      !variants.some((v) => (v.preset_id || '') === 'uk-pants')
    ) {
      variants = csv.variants;
    }

    let disclosures = normalizeDisclosureRows(asRows('disclosure_library'));
    if (
      !disclosuresUsable(disclosures) ||
      !disclosures.some(
        (d) =>
          (d.preset_id || '') === 'uk-outerwear' &&
          ['jacket', 'blazer'].includes(String(d.keyword || '').toLowerCase()),
      )
    ) {
      disclosures = csv.disclosures;
    }

    return {
      vendors,
      productTypes: asRows('product_type').length ? asRows('product_type') : csv.productTypes,
      collections: asRows('collection').length ? asRows('collection') : csv.collections,
      prompts,
      variants,
      taxonomyKeywords: Object.keys(taxonomyKeywords).length
        ? taxonomyKeywords
        : csv.taxonomyKeywords,
      disclosures,
    };
  } catch {
    return null;
  }
}

/** Load lookup tables from Postgres when seeded, else repo CSVs (cached). */
export async function refreshLookupCache(force = false): Promise<void> {
  if (cache && !force) return;
  const fromDb = await loadLookupTablesFromDb();
  cache = fromDb ?? loadLookupTablesFromCsv();
  cacheSource = fromDb ? 'db' : 'csv';
}

function loadLookupTables() {
  if (!cache) cache = loadLookupTablesFromCsv();
  return cache;
}

/** Short keywords use word boundaries so "baggy" does not match disclosure keyword "bag". */
export function disclosureKeywordMatches(searchText: string, keyword: string): boolean {
  const kw = String(keyword || '').trim().toLowerCase();
  if (!kw) return false;
  const search = String(searchText || '').toLowerCase();
  const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (kw.length <= 4) {
    return new RegExp(`\\b${escaped}s?\\b`, 'i').test(search);
  }
  return search.includes(kw);
}

export type DisclosureResolveOpts = {
  variantPresetId?: string;
  collection?: string;
  productCategory?: string;
};

/** Same preset family as Variant preset / Collection + QA prompts (e.g. womens-outerwear → uk-outerwear). */
export function disclosurePresetAnchor(opts: DisclosureResolveOpts): string {
  const vid = String(opts.variantPresetId || '').trim();
  if (vid && vid.startsWith('uk-')) return vid;
  const coll = String(opts.collection || '').toLowerCase();
  const cat = String(opts.productCategory || '').toLowerCase();
  if (coll.includes('outerwear')) return 'uk-outerwear';
  if (coll.includes('dress')) return 'uk-dresses';
  if (coll.includes('tops') || coll.includes('shirts') || coll.includes('intimates')) {
    return 'uk-shirts';
  }
  if (coll.includes('pants') || coll.includes('bottoms')) {
    if (cat.includes('jean') || cat.includes('denim')) return 'uk-jeans';
    if (
      cat.includes('skirt') ||
      ((cat.includes('short') || /\bshorts\b/.test(cat)) &&
        !cat.includes('shirt') &&
        !cat.includes('sleeve'))
    ) {
      return 'uk-trousers';
    }
    return 'uk-pants';
  }
  if (cat.includes('pant') || cat.includes('trouser') || cat.includes('chino') || cat.includes('legging')) {
    if (cat.includes('jean') || (cat.includes('denim') && !cat.includes('jacket'))) return 'uk-jeans';
    return 'uk-pants';
  }
  if (coll.includes('shoe')) return 'uk-shoes';
  if (coll.includes('accessories')) return 'uk-bags';
  return '';
}

function resolveDisclosureWithinPreset(
  rows: Record<string, string>[],
  searchText: string,
  presetId: string,
): { presetId: string; disclosures: string } | null {
  const presetRows = rows.filter(
    (r) => String(r.preset_id || '').trim() === presetId,
  );
  if (!presetRows.length) return null;

  let bestRow: Record<string, string> | null = null;
  let bestPriority = -1;
  for (const row of presetRows) {
    const kw = String(row.keyword || '').trim().toLowerCase();
    if (kw && !disclosureKeywordMatches(searchText, kw)) continue;
    const pri = parseInt(String(row.priority || '0'), 10);
    if (kw && pri > bestPriority) {
      bestPriority = pri;
      bestRow = row;
    }
  }
  if (bestRow) {
    return {
      presetId: String(bestRow.preset_id || '').trim(),
      disclosures: String(bestRow.disclosure_text || '').trim(),
    };
  }

  const sorted = [...presetRows].sort(
    (a, b) =>
      parseInt(String(b.priority || '0'), 10) - parseInt(String(a.priority || '0'), 10),
  );
  const withKw = sorted.find((r) => String(r.keyword || '').trim());
  const pick = withKw || sorted[0];
  return {
    presetId: String(pick.preset_id || '').trim(),
    disclosures: String(pick.disclosure_text || '').trim(),
  };
}

function isOuterwearProductCategory(productCategory: string): boolean {
  const cat = productCategory.toLowerCase();
  return (
    cat.includes('outerwear') ||
    /\b(jacket|coat|blazer|vest|hoodie|parka|puffer|windbreaker|fleece)\b/.test(cat)
  );
}

function isOuterwearDisclosureContext(productCategory: string, searchText: string): boolean {
  const hay = `${productCategory} ${searchText}`.toLowerCase();
  return (
    isOuterwearProductCategory(productCategory) ||
    /\b(blazer|jacket|coat|outerwear|hoodie|parka|bomber|puffer|trucker|fleece)\b/.test(hay)
  );
}

/** Mirrors Google Sheet DisclosureLibrary formulas (Master_Sheetv1). */
export function resolveDisclosureFromLibrary(
  rows: Record<string, string>[],
  searchText: string,
  variantProfile: string,
  opts?: DisclosureResolveOpts,
): { presetId: string; disclosures: string } {
  const anchor = disclosurePresetAnchor({
    variantPresetId: opts?.variantPresetId,
    collection: opts?.collection,
    productCategory: opts?.productCategory,
  });
  if (anchor) {
    const anchored = resolveDisclosureWithinPreset(rows, searchText, anchor);
    if (anchored) return anchored;
  }

  const outerwearCtx = isOuterwearDisclosureContext(
    opts?.productCategory || '',
    searchText,
  );
  let bestRow: Record<string, string> | null = null;
  let bestPriority = -1;

  const catHay = String(opts?.productCategory || '').toLowerCase();
  const isBottomsGarment =
    catHay.includes('pant') ||
    catHay.includes('short') ||
    catHay.includes('skirt') ||
    catHay.includes('jean') ||
    /\bsweatpants?\b/.test(searchText);

  for (const row of rows) {
    const kw = String(row.keyword || '').trim().toLowerCase();
    if (!kw || !disclosureKeywordMatches(searchText, kw)) continue;
    if (kw === 'fleece' && isBottomsGarment) continue;
    const presetId = String(row.preset_id || '').trim();
    if (outerwearCtx && presetId === 'uk-shirts' && ['shirt', 'blouse', 'tee'].includes(kw)) {
      continue;
    }
    if (
      outerwearCtx &&
      ['uk-trousers', 'uk-pants', 'uk-jeans'].includes(presetId) &&
      ['pant', 'pants', 'trouser', 'chino', 'jean', 'denim'].includes(kw)
    ) {
      continue;
    }
    const pri = parseInt(String(row.priority || '0'), 10);
    if (pri > bestPriority) {
      bestPriority = pri;
      bestRow = row;
    }
  }

  if (bestRow) {
    return {
      presetId: String(bestRow.preset_id || '').trim(),
      disclosures: String(bestRow.disclosure_text || '').trim(),
    };
  }

  const profile = variantProfile.trim();
  const search = String(searchText || '').toLowerCase();
  const outerwearHint = /\b(blazer|jacket|coat|outerwear|hoodie|parka|bomber|puffer|trucker)\b/.test(
    search,
  );
  const byProfile =
    outerwearHint && profile === 'clothing_alpha'
      ? rows.find(
          (r) =>
            String(r.match_profile || '').trim() === profile &&
            String(r.preset_id || '').trim() === 'uk-outerwear',
        )
      : rows.find((r) => String(r.match_profile || '').trim() === profile);
  if (byProfile) {
    return {
      presetId: String(byProfile.preset_id || '').trim(),
      disclosures: String(byProfile.disclosure_text || '').trim(),
    };
  }

  const fallback =
    rows.find((r) => String(r.preset_id || '').trim() === 'uk-general') ||
    rows[rows.length - 1];
  return {
    presetId: String(fallback?.preset_id || 'uk-general').trim(),
    disclosures: String(fallback?.disclosure_text || '').trim(),
  };
}

function resolveShopifyCategoryGid(
  typeRow: Record<string, string> | null,
  productCategory: string,
  url: string,
) {
  const { taxonomyKeywords } = loadLookupTables();
  const prefix = 'gid://shopify/TaxonomyCategory/';
  const candidates: string[] = [];
  const kw = (typeRow?.shopify_taxonomy_keyword || '').trim().toLowerCase();
  if (kw) candidates.push(kw);
  const cat = productCategory.toLowerCase();
  const u = url.toLowerCase();
  const puffHint = u.includes('puff') || cat.includes('puffer');
  if (puffHint) candidates.unshift('puffer', 'puff');
  if (u.includes('trucker') || cat.includes('trucker')) candidates.unshift('trucker');
  if (u.includes('blazer') || cat.includes('blazer')) candidates.unshift('blazer');
  const everlaneJktSlug = /(?:^|[-/])jkt(?:[-/]|$)/.test(u);
  if (
    !puffHint &&
    (everlaneJktSlug ||
      u.includes('jacket') ||
      (cat.includes('outerwear') && cat.includes('jacket') && !cat.includes('puffer')))
  ) {
    candidates.unshift('jacket', 'coat', 'field-jacket');
  }
  const sweaterHint =
    u.includes('sweater') ||
    u.includes('swtr') ||
    cat.includes('sweater') ||
    cat.includes('sweatshirt');
  if (sweaterHint && !everlaneJktSlug && !cat.includes('jacket')) {
    candidates.unshift('sweater', 'sweaters');
  }
  if (u.includes('field-jacket') || /\bfield\s+jackets?\b/i.test(`${u} ${cat}`)) {
    candidates.unshift('field-jacket', 'field jacket');
  }
  const denimBottoms =
    (cat.includes('jean') || u.includes('/jeans/') || /\bdenim\b/.test(u)) &&
    !u.includes('trucker') &&
    !slugOrTitleLooksLikeVest(url) &&
    !cat.includes('jacket') &&
    !cat.includes('outerwear');
  if (denimBottoms) candidates.push('jeans', 'jean');
  if (cat.includes('dress') || u.includes('/dress') || /-dress(?:-|\?|$)/.test(u))
    candidates.push('dress', 'dresses');
  if (cat.includes('t-shirt') || cat.includes('tee')) candidates.push('t-shirt', 'tshirt');
  if (cat.includes('hoodie') || cat.includes('fleece') || cat.includes('sweatshirt'))
    candidates.push('hoodie', 'sweatshirt');
  if (!puffHint && (cat.includes('jacket') || cat.includes('coat'))) candidates.push('jacket', 'coat');
  if (cat.includes('shoe') || cat.includes('sneaker') || cat.includes('boot'))
    candidates.push('sneaker', 'shoe');
  if (cat.includes('bag')) candidates.push('bag');
  if (cat.includes('short')) candidates.push('shorts', 'short');
  if (cat.includes('skirt')) candidates.push('skirt');
  const looksLikeDress =
    cat.includes('dress') || /\bdress(?:es)?\b/.test(u) || /-dress(?:-|\?|$)/.test(u);
  if (
    !looksLikeDress &&
    (cat.includes('shirt') || cat.includes('blouse') || u.includes('/linen/'))
  )
    candidates.push('shirt', 'shirts', 'linen');
  if (cat.includes('pant') || cat.includes('trouser') || cat.includes('chino')) {
    candidates.unshift('pant', 'pants', 'chinos', 'trouser');
  }
  if (/(?:^|\/|-)chino(?:-|$|\?)/.test(u) || /\bchinos?\b/.test(u)) {
    candidates.unshift('chinos', 'pant', 'pants');
  }

  for (const c of candidates) {
    const slug = taxonomyKeywords[c];
    if (slug) return `${prefix}${slug}`;
  }
  return '';
}

/** Description “tee” must not drive taxonomy when URL/hint category is pants/chinos. */
function productTypeRowConflictsWithCategory(
  typeRow: Record<string, string> | null,
  productCategory: string,
): boolean {
  if (!typeRow?.product_type || !productCategory) return false;
  const row = typeRow.product_type.toLowerCase();
  const cat = productCategory.toLowerCase();
  if (row === cat) return false;
  const rowTop =
    row.includes('t-shirt') ||
    (/\btee\b/.test(row) && !row.includes('sweater')) ||
    row.includes('blouse') ||
    (row.includes('top') && !row.includes('sweatshirt'));
  const catBottoms =
    cat.includes('pant') ||
    cat.includes('jean') ||
    cat.includes('short') ||
    cat.includes('skirt') ||
    cat.includes('trouser');
  if (rowTop && catBottoms) return true;
  const rowBottoms =
    row.includes('pant') ||
    row.includes('jean') ||
    row.includes('short') ||
    row.includes('skirt');
  const catTop =
    (cat.includes('shirt') && !cat.includes('sweatshirt')) ||
    cat.includes('t-shirt') ||
    (/\btee\b/.test(cat) && !cat.includes('sweater'));
  if (rowBottoms && catTop) return true;
  return false;
}

function resolveShopifyCategoryWithSuggest(
  typeRow: Record<string, string> | null,
  productCategory: string,
  url: string,
  searchText: string,
  lookupGender: AudienceGender | null,
): {
  gid: string;
  taxonomyName: string;
  taxonomyPath: string;
  taxonomySource: 'keyword' | 'index' | '';
  indexScore: number | null;
} {
  const keywordGid = resolveShopifyCategoryGid(typeRow, productCategory, url);
  const hay = [url, productCategory, searchText].filter(Boolean).join(' ');
  const indexHit = suggestTaxonomyFromIndex(hay, lookupGender);

  let gid = keywordGid;
  let source: 'keyword' | 'index' | '' = keywordGid ? 'keyword' : '';

  // Keyword map (shirt, linen, …) is curated — fuzzy index only fills gaps, never overrides.
  if (!gid && indexHit && taxonomyGidAllowedForAudience(indexHit.gid, lookupGender)) {
    gid = indexHit.gid;
    source = 'index';
  }

  if (gid && !taxonomyGidAllowedForAudience(gid, lookupGender)) {
    gid = keywordGid && taxonomyGidAllowedForAudience(keywordGid, lookupGender) ? keywordGid : '';
    source = gid && keywordGid === gid ? 'keyword' : '';
  }

  const described = gid ? describeTaxonomyGid(gid) : null;
  return {
    gid,
    taxonomyName: described?.name || indexHit?.name || '',
    taxonomyPath: described?.fullName || indexHit?.fullName || '',
    taxonomySource: source,
    indexScore: indexHit?.score ?? null,
  };
}

/** When URL has no /women/ or /men/, use resolved lookup category (e.g. Women > Shirts). */
export function detectGenderFromProductCategory(productCategory: string): 'men' | 'women' | 'kids' | null {
  const c = productCategory.trim().toLowerCase();
  if (c.startsWith('women >') || c.startsWith('women>')) return 'women';
  if (c.startsWith('men >') || c.startsWith('men>')) return 'men';
  if (c.startsWith('kids >') || c.startsWith('kids>')) return 'kids';
  // Competitor product_type strings (e.g. Fashion Nova "Mens Jackets")
  if (/\bwomen'?s?\b/.test(c) && !/\bmens?\b/.test(c)) return 'women';
  if (/\bmens?\b/.test(c) && !/\bwomen'?s?\b/.test(c)) return 'men';
  return null;
}

function collectionConflictsWithGender(
  handle: string,
  gender: 'men' | 'women' | 'kids' | null,
): boolean {
  if (!gender || !handle) return false;
  const h = handle.toLowerCase();
  if (gender === 'women' && (h.startsWith('mens-') || h === 'mens')) return true;
  if (gender === 'men' && (h.startsWith('womens-') || h === 'womens')) return true;
  return false;
}

function genderMatches(rowGender: string, urlGender: 'men' | 'women' | 'kids' | null) {
  const g = rowGender.trim().toLowerCase();
  if (!g) return true;
  if (!urlGender) return true;
  return g === urlGender;
}

/** Companion pieces named in PDP copy (“wear with a tee”) — not the product itself. */
const STYLING_COMPANION_KEYWORDS = new Set([
  'tee',
  't-shirt',
  'shirt',
  'shirts',
  'blouse',
  'blazer',
  'jacket',
  'coat',
  'sweater',
  'sweaters',
  'swtr',
  'hoodie',
  'cardigan',
  'sneaker',
  'shoe',
  'boot',
  'trainer',
  'heel',
  'skirt',
  'dress',
  'jean',
  'jeans',
]);

/** Remove wear-with / pair-with styling sentences before description keyword scans. */
export function stripWearWithStylingCopy(text: string): string {
  let t = String(text || '');
  const patterns = [
    /\bwears?\s+(?:it|them|this|these|those)\s+with\b[^.!?;\n]*/gi,
    /\bwears?\s+with\b[^.!?;\n]*/gi,
    /\bpair(?:s|ed|ing)?\s+(?:it|them|this|these|those)?\s*with\b[^.!?;\n]*/gi,
    /\bstyle(?:s|d)?\s+(?:it|them|this|these|those)?\s*with\b[^.!?;\n]*/gi,
    /\blayer(?:s|ed|ing)?\s+(?:over|under|beneath|on)\b[^.!?;\n]*/gi,
    /\b(?:perfect|great|ideal)\s+with\b[^.!?;\n]*/gi,
    /\b(?:works?|work)\s+with\b[^.!?;\n]*/gi,
  ];
  for (const re of patterns) t = t.replace(re, ' ');
  return t.replace(/\s{2,}/g, ' ').trim();
}

function descriptionSliceFromSearch(searchText: string, url: string, titleOnly: string): string {
  let d = searchText;
  const u = url.trim();
  const title = titleOnly.trim();
  if (u && d.includes(u)) d = d.replace(u, ' ');
  if (title && d.includes(title)) d = d.replace(title, ' ');
  return d.trim();
}

function keywordSearchHay(
  matchWhere: string,
  searchText: string,
  url: string,
  titleOnly: string,
  keyword: string,
): string {
  const where = (matchWhere || 'any').toLowerCase();
  if (where === 'url') return url.toLowerCase();
  if (where === 'title') return titleOnly.toLowerCase();
  const kw = keyword.trim().toLowerCase();
  const garmentHay = `${url} ${titleOnly}`.toLowerCase();
  if (!STYLING_COMPANION_KEYWORDS.has(kw)) {
    return `${searchText} ${url}`.toLowerCase();
  }
  const descHay = stripWearWithStylingCopy(
    descriptionSliceFromSearch(searchText, url, titleOnly),
  );
  return `${garmentHay} ${descHay} ${url}`.toLowerCase().replace(/\s{2,}/g, ' ');
}

function keywordMatches(
  keyword: string,
  matchWhere: string,
  searchText: string,
  url: string,
  titleOnly: string,
) {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return false;
  const where = (matchWhere || 'any').toLowerCase();
  const hay = keywordSearchHay(where, searchText, url, titleOnly, keyword);

  // "short" in lookup tables must not match short-sleeve shirts (Everlane linen-ss-shirt, titles).
  if (kw === 'short') {
    if (/short[- ]sleeve/i.test(hay)) return false;
    if (/\bshirt\b/.test(hay) && !/\bshorts\b/.test(hay) && !hay.includes('/shorts/')) return false;
    if (/\bshorts\b/.test(hay) || hay.includes('/shorts/')) return true;
    return /\bshort\b/.test(hay);
  }

  if (kw === 'dress' || kw === 'dresses') {
    const hayDress = hay.replace(/\bdress\s+code\b/gi, ' ').replace(/\bdress\s+shirt\b/gi, ' ');
    if (where === 'url') {
      return /(?:^|\/|-)dress(?:es)?(?:-|\?|$|\/)/.test(hayDress) || hayDress.includes('/dresses/');
    }
    return /\bdress(?:es)?\b/.test(hayDress);
  }

  // Denim vests / gilets (US Edwin Denim Look Vest) — not jeans or womens-bottoms.
  if (kw === 'denim' || kw === 'jean' || kw === 'jeans') {
    const garment = `${url} ${titleOnly}`.toLowerCase();
    if (slugOrTitleLooksLikeVest(url, titleOnly)) return false;
    if (/\b(jacket|blazer|coat|trucker)\b/.test(garment)) return false;
  }

  // Fleece fabric in sweatpants/joggers is not a fleece jacket (MATE, Everlane lounge).
  if (kw === 'fleece') {
    if (/\bsweatpants?\b/.test(hay) || /\bjoggers?\b/.test(hay) || /sweatpant/.test(hay)) return false;
    return hay.includes('fleece');
  }

  if (kw === 'crew' || kw === 'crew neck') {
    const u = url.toLowerCase();
    if (/(?:^|-)liner(?:-|$)/.test(u) || u.includes('long-liner') || /\bjacket\b/.test(u)) {
      return false;
    }
  }

  if (kw === 'tee' || kw === 't-shirt') {
    const u = url.toLowerCase();
    if (/(?:^|-)liner(?:-|$)/.test(u) || u.includes('long-liner')) return false;
  }

  // “shirt” must not match t-shirt / sweatshirt (Skims long-sleeve tee titles & slugs).
  if (kw === 'shirt' || kw === 'shirts') {
    if (/\bt[- ]?shirts?\b/.test(hay) || /\bsweatshirts?\b/.test(hay) || /(?:^|\/|-)t-shirt/.test(hay)) {
      return false;
    }
    return /\bshirts?\b/.test(hay);
  }

  // Everlane PDP “Store type: Sweaters” must not override tank / caftan / woven shirt slugs & titles.
  if (kw === 'sweater' || kw === 'sweaters' || kw === 'swtr') {
    const garment = `${url} ${titleOnly}`.toLowerCase();
    if (/\btank\b/.test(garment) || /(?:^|-)tank(?:-|$)/.test(url.toLowerCase())) return false;
    if (/\bcaftan\b/.test(garment)) return false;
    if (
      /\bshirt\b/.test(garment) &&
      !/\bsweatshirt\b/.test(garment) &&
      !/\bsweater\b/.test(garment)
    ) {
      return false;
    }
    if (
      /store type:\s*sweaters?\b/i.test(hay) &&
      !/\bsweater\b/.test(garment) &&
      (/\btank\b/.test(garment) || /\bcaftan\b/.test(garment))
    ) {
      return false;
    }
  }

  if (kw.length <= 4) {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}s?\\b`, 'i').test(hay);
  }
  return hay.includes(kw);
}

function pickBestMapRow(
  rows: Record<string, string>[],
  url: string,
  urlGender: 'men' | 'women' | 'kids' | null,
  searchText: string,
  titleOnly: string,
) {
  const hits = rows
    .filter((r) => genderMatches(r.gender || '', urlGender))
    .filter((r) =>
      keywordMatches(r.keyword || '', r.match_where || 'any', searchText, url, titleOnly),
    )
    .map((r) => ({
      row: r,
      priority: Number(r.priority) || 999,
      keywordLen: (r.keyword || '').length,
    }))
    .sort((a, b) => a.priority - b.priority || b.keywordLen - a.keywordLen);
  return hits[0]?.row ?? null;
}

function resolveVendorMatch(url: string) {
  const { vendors } = loadLookupTables();
  const lower = url.toLowerCase();
  for (const row of vendors) {
    const domain = (row.domain || '').trim().toLowerCase();
    if (domain && lower.includes(domain)) {
      return { domain, vendor: row.vendor || '' };
    }
  }
  return null;
}

function resolveVendor(url: string) {
  return resolveVendorMatch(url)?.vendor || '';
}

/** Domain map vendor name when sheet / scrape left Vendor blank (sync, for UI + sheet prep). */
export function resolveVendorFromUrl(productUrl: string): string {
  return resolveVendor(productUrl);
}

function buildSearchText(url: string, opts?: LookupEnrichOpts) {
  return [url, opts?.title, opts?.description].filter(Boolean).join(' ').trim();
}

function isJeanCategory(productCategory: string, url: string) {
  const cat = productCategory.toLowerCase();
  const u = url.toLowerCase();
  return cat.includes('jean') || (cat.includes('denim') && /\/jeans?\//.test(u));
}

function isShortsGarment(productCategory: string, url: string): boolean {
  const cat = productCategory.toLowerCase();
  const u = url.toLowerCase();
  return (
    (cat.includes('short') && !cat.includes('shirt') && !cat.includes('sleeve')) ||
    (/\bshorts\b/.test(u) && !u.includes('short-sleeve') && !u.includes('shortsleeve'))
  );
}

/** Pants/trousers/chinos/joggers — not jeans, skirts, or shorts. */
function isPantsGarmentCategory(
  productCategory: string,
  url: string,
  collectionHandle = '',
): boolean {
  const cat = productCategory.toLowerCase();
  const coll = collectionHandle.toLowerCase();
  const u = url.toLowerCase();
  if (isJeanCategory(productCategory, url)) return false;
  if (/\bshirt\b/.test(cat) && !cat.includes('sweatshirt')) return false;
  if (cat.includes('skirt') || isShortsGarment(productCategory, url)) return false;
  return (
    cat.includes('pant') ||
    cat.includes('trouser') ||
    cat.includes('chino') ||
    cat.includes('legging') ||
    coll === 'mens-pants' ||
    coll === 'mens-bottoms' ||
    (coll.includes('bottoms') && !coll.includes('skirts')) ||
    /\/pant/.test(u) ||
    /womens-.*-pant/.test(u) ||
    (/\bpants\b/.test(u) && !/\bshorts\b/.test(u))
  );
}

/** Alpha or numeric pants / skirts / shorts — not woven shirts (uk-shirts fallback). */
function isBottomsGarmentCategory(
  productCategory: string,
  url: string,
  collectionHandle = '',
) {
  const cat = productCategory.toLowerCase();
  const coll = collectionHandle.toLowerCase();
  const u = url.toLowerCase();
  if (isJeanCategory(productCategory, url)) return false;
  if (/\bshirt\b/.test(cat) && !cat.includes('sweatshirt')) return false;
  return (
    isPantsGarmentCategory(productCategory, url, collectionHandle) ||
    cat.includes('skirt') ||
    isShortsGarment(productCategory, url) ||
    coll.includes('bottoms') ||
    coll === 'mens-pants' ||
    coll === 'mens-bottoms' ||
    /\/pant/.test(u) ||
    /womens-.*-pant/.test(u)
  );
}

function variantPresetRow(variants: Record<string, string>[], presetId: string) {
  const pick = variants.find((v) => (v.preset_id || '') === presetId);
  if (!pick) return null;
  return {
    variantPresetId: pick.preset_id || '',
    option1Name: pick.option1_name || '',
    option1Values: pick.option1_values || '',
    option2Name: pick.option2_name || '',
    option2Values: pick.option2_values || '',
    option3Name: pick.option3_name || '',
    option3Values: pick.option3_values || '',
  };
}

function resolveVariantPreset(
  variantProfile: string,
  productCategory: string,
  url: string,
  collectionHandle = '',
) {
  const { variants } = loadLookupTables();
  const profile = variantProfile.trim();
  const cat = productCategory.toLowerCase();
  const u = url.toLowerCase();
  const isDress =
    cat.includes('dress') || /\bdress(?:es)?\b/.test(u) || /-dress(?:-|\?|$)/.test(u);

  if (isDress && profile === 'clothing_alpha') {
    const dressPreset = variants.find((v) => (v.preset_id || '') === 'uk-dresses');
    if (dressPreset) {
      return {
        variantPresetId: dressPreset.preset_id || '',
        option1Name: dressPreset.option1_name || '',
        option1Values: dressPreset.option1_values || '',
        option2Name: dressPreset.option2_name || '',
        option2Values: dressPreset.option2_values || '',
        option3Name: dressPreset.option3_name || '',
        option3Values: dressPreset.option3_values || '',
      };
    }
  }

  const isTee =
    cat.includes('t-shirt') ||
    (/\btee\b/.test(cat) && !cat.includes('sweatshirt') && !cat.includes('sweater'));
  if (isTee && profile === 'clothing_alpha') {
    const teePreset = variants.find((v) => (v.preset_id || '') === 'uk-tees');
    if (teePreset) {
      return {
        variantPresetId: teePreset.preset_id || '',
        option1Name: teePreset.option1_name || '',
        option1Values: teePreset.option1_values || '',
        option2Name: teePreset.option2_name || '',
        option2Values: teePreset.option2_values || '',
        option3Name: teePreset.option3_name || '',
        option3Values: teePreset.option3_values || '',
      };
    }
  }

  const isKnitSweater =
    cat.includes('sweater') ||
    cat.includes('cardigan') ||
    cat.includes('sweatshirt') ||
    ((cat.includes('hoodie') || cat.includes('fleece')) &&
      !cat.includes('jacket') &&
      !cat.includes('coat') &&
      !cat.includes('blazer'));
  if (isKnitSweater && profile === 'clothing_alpha') {
    const knit = variantPresetRow(variants, 'uk-sweaters');
    if (knit) return knit;
  }

  if (profile === 'clothing_numeric' && isJeanCategory(productCategory, url)) {
    const jeans = variantPresetRow(variants, 'uk-jeans');
    if (jeans) return jeans;
  }

  if (
    (profile === 'clothing_alpha' || profile === 'clothing_numeric') &&
    isPantsGarmentCategory(productCategory, url, collectionHandle)
  ) {
    const pants = variantPresetRow(variants, 'uk-pants');
    if (pants) return pants;
  }

  if (
    (profile === 'clothing_alpha' || profile === 'clothing_numeric') &&
    isBottomsGarmentCategory(productCategory, url, collectionHandle) &&
    !isPantsGarmentCategory(productCategory, url, collectionHandle)
  ) {
    const trousers = variantPresetRow(variants, 'uk-trousers');
    if (trousers) return trousers;
  }

  const matches = variants.filter((v) => (v.match_profile || '') === profile);
  const isAlphaShirtOnly =
    /\bshirt\b/.test(cat) && !cat.includes('sweatshirt') && !cat.includes('t-shirt');
  const isOuterwearJacket =
    (cat.includes('jacket') ||
      cat.includes('coat') ||
      (cat.includes('outerwear') &&
        !cat.includes('sweatshirt') &&
        !cat.includes('sweater') &&
        !cat.includes('hoodie')) ||
      cat.includes('blazer')) &&
    !isAlphaShirtOnly;
  if (isOuterwearJacket) {
    const outer = variants.find((v) => (v.preset_id || '') === 'uk-outerwear');
    if (outer) {
      return {
        variantPresetId: outer.preset_id || '',
        option1Name: outer.option1_name || '',
        option1Values: outer.option1_values || '',
        option2Name: outer.option2_name || '',
        option2Values: outer.option2_values || '',
        option3Name: outer.option3_name || '',
        option3Values: outer.option3_values || '',
      };
    }
  }
  const uk = matches.find((v) => (v.preset_id || '').startsWith('uk-'));
  const pick = uk || matches[0];
  if (!pick) {
    return {
      variantPresetId: '',
      option1Name: '',
      option1Values: '',
      option2Name: '',
      option2Values: '',
      option3Name: '',
      option3Values: '',
    };
  }
  return {
    variantPresetId: pick.preset_id || '',
    option1Name: pick.option1_name || '',
    option1Values: pick.option1_values || '',
    option2Name: pick.option2_name || '',
    option2Values: pick.option2_values || '',
    option3Name: pick.option3_name || '',
    option3Values: pick.option3_values || '',
  };
}

function slugOrTitleLooksLikeVest(url: string, titleOnly = ''): boolean {
  const u = url.toLowerCase();
  const garment = `${u} ${titleOnly}`.toLowerCase();
  return (
    /(?:^|\/|-)vest(?:-|$|\?)/.test(u) ||
    /\bgilet\b/.test(garment) ||
    /\bvest\b/.test(garment)
  );
}

/** Denim in slug/title without jacket/vest/trucker cues — usually jeans, not outerwear. */
function isDenimBottomsContext(url: string, titleOnly = ''): boolean {
  const u = url.toLowerCase();
  if (slugOrTitleLooksLikeVest(url, titleOnly)) return false;
  if (u.includes('trucker')) return false;
  const garment = `${u} ${titleOnly}`.toLowerCase();
  if (/\b(jacket|blazer|coat)\b/.test(garment)) return false;
  return /\b(jean|jeans|denim)\b/.test(garment);
}

function applyUrlCategoryHints(
  url: string,
  lookupGender: 'men' | 'women' | 'kids' | null,
  typeRow: Record<string, string> | null,
) {
  const u = url.toLowerCase();
  const base = typeRow?.product_type || '';
  // Denim trucker jackets (Fashion Nova etc.) — slug has "denim" but not "jacket"
  if (u.includes('trucker')) {
    const women = lookupGender === 'women' || (u.includes('women') && !u.includes('mens'));
    return {
      product_type: women ? 'Women > Outerwear > Jacket' : 'Men > Outerwear > Jacket',
      variant_profile: 'clothing_alpha',
      collection_handle: women ? 'womens-outerwear' : 'mens-outerwear',
    };
  }
  if (
    lookupGender === 'men' ||
    u.includes('/men/') ||
    u.includes('/mens/') ||
    /\bmens[-/]/.test(u) ||
    /\/products\/m-/i.test(u)
  ) {
    if (/\b(swtr|sweater|pullover|pull-ls|hoodie|fleece|sweatshirt|fullzip|rollneck)\b/.test(u)) {
      return {
        product_type: 'Men > Outerwear > Sweatshirt',
        variant_profile: 'clothing_alpha',
        collection_handle: 'mens-sweaters',
      };
    }
    if (u.includes('oxford') || u.includes('-oxford-'))
      return {
        product_type: 'Men > Shirts > Oxford',
        variant_profile: 'clothing_alpha',
        collection_handle: 'mens-shirts',
      };
    if (
      u.includes('linen-ss') ||
      u.includes('linen-shirt') ||
      (u.includes('/linen/') && (u.includes('/shirt') || u.includes('/shirts/'))) ||
      (/\blinen\b/.test(u) && u.includes('shirt') && !u.includes('poplin'))
    )
      return {
        product_type: 'Men > Shirts > Linen',
        variant_profile: 'clothing_alpha',
        collection_handle: 'mens-shirts',
      };
    if (
      u.includes('-shirt') ||
      u.includes('/shirt') ||
      u.includes('poplin') ||
      u.includes('corduroy') ||
      u.includes('fic-shrt')
    )
      return {
        product_type: 'Men > Shirts > Casual',
        variant_profile: 'clothing_alpha',
        collection_handle: 'mens-shirts',
      };
    if (u.includes('/jeans/') || u.includes('/denim/'))
      return {
        product_type: 'Men > Jeans > Straight',
        variant_profile: 'clothing_numeric',
        collection_handle: 'mens-pants',
      };
    if (u.includes('/shorts/'))
      return {
        product_type: 'Men > Shorts > Casual',
        variant_profile: 'clothing_alpha',
        collection_handle: 'mens-pants',
      };
    if (u.includes('/pants/') || u.includes('/trouser/'))
      return {
        product_type: 'Men > Pants > Casual',
        variant_profile: 'clothing_alpha',
        collection_handle: 'mens-pants',
      };
  }
  if (lookupGender === 'women' || u.includes('women') || u.includes('womens')) {
    if (u.includes('field-jacket') || /\bfield-jacket\b/.test(u)) {
      return {
        product_type: 'Women > Outerwear > Jacket',
        variant_profile: 'clothing_alpha',
        collection_handle: 'womens-outerwear',
      };
    }
    if (u.includes('-dress') || u.includes('/dress') || /\bmidi-dress\b/.test(u)) {
      return {
        product_type: 'Women > Dresses > Casual',
        variant_profile: 'clothing_alpha',
        collection_handle: 'womens-dresses',
      };
    }
  }
  if (slugOrTitleLooksLikeVest(url)) {
    const women =
      lookupGender === 'women' ||
      (u.includes('women') && !u.includes('mens')) ||
      (!lookupGender && !/\bmens?\b/.test(u));
    return {
      product_type: women ? 'Women > Outerwear > Jacket' : 'Men > Outerwear > Jacket',
      variant_profile: 'clothing_alpha',
      collection_handle: women ? 'womens-outerwear' : 'mens-outerwear',
    };
  }
  if (lookupGender === 'men' && !/\bwomen'?s?\b/.test(u)) {
    if (isDenimBottomsContext(url)) {
      return {
        product_type: 'Men > Jeans > Straight',
        variant_profile: 'clothing_numeric',
        collection_handle: 'mens-pants',
      };
    }
    if (/\b(pant|pants|chino|trouser|jogger|baggy|straight|wide-leg)\b/.test(u)) {
      return {
        product_type: 'Men > Pants > Casual',
        variant_profile: 'clothing_alpha',
        collection_handle: 'mens-pants',
      };
    }
  }
  if (lookupGender === 'women' && !/\bmens?\b/.test(u)) {
    if (isDenimBottomsContext(url)) {
      return {
        product_type: 'Women > Jeans > Straight',
        variant_profile: 'clothing_numeric',
        collection_handle: 'womens-bottoms',
      };
    }
    if (/\b(pant|pants|legging|baggy|straight|wide-leg)\b/.test(u)) {
      return {
        product_type: 'Women > Pants > Casual',
        variant_profile: 'clothing_alpha',
        collection_handle: 'womens-bottoms',
      };
    }
  }
  if (!base) return null;
  return {
    product_type: base,
    variant_profile: typeRow?.variant_profile || 'clothing_alpha',
    collection_handle: typeRow?.collection_handle || '',
  };
}

function categoryStartsWithGender(
  productCategory: string,
  which: 'men' | 'women',
): boolean {
  const c = String(productCategory || '').trim().toLowerCase();
  if (which === 'women') return c.startsWith('women >') || c.startsWith('women>');
  return c.startsWith('men >') || c.startsWith('men>');
}

function resolvePromptId(
  productCategory: string,
  url: string,
  gender: 'men' | 'women' | 'kids' | null,
  collectionHandle = '',
) {
  const cat = productCategory.toLowerCase();
  const u = url.toLowerCase();
  const coll = collectionHandle.toLowerCase();
  const catWomen = categoryStartsWithGender(productCategory, 'women');
  const catMen = categoryStartsWithGender(productCategory, 'men');
  const isWomen =
    gender === 'women' ||
    catWomen ||
    /\/women\//.test(u) ||
    /womens[-_]/.test(u);
  const isMen =
    !isWomen &&
    (gender === 'men' ||
      catMen ||
      /\/men\/|\/mens\//.test(u) ||
      /\/products\/m-/i.test(u));

  const mangoLinen =
    u.includes('mango.com') &&
    ((cat.includes('linen') && cat.includes('shirt')) ||
      (u.includes('/linen/') && (u.includes('/shirt') || u.includes('/shirts/'))));
  if (mangoLinen) return 'mango-linen-qa90';

  if (isWomen && (u.includes('long-liner') || (u.includes('/products/womens-renew-') && u.includes('liner')))) {
    return 'womens-outerwear-qa90';
  }
  if (isWomen && (/(?:^|[-/])hnly(?:[-/]|$)/.test(u) || u.includes('rag-hen'))) {
    return 'womens-top-qa90';
  }

  if (coll === 'mens-tees' || (isMen && (cat.includes('t-shirt') || (/\btee\b/.test(cat) && !cat.includes('sweater')))))
    return 'mens-tee-qa90';
  if (coll === 'womens-tees' || (isWomen && (cat.includes('t-shirt') || (/\btee\b/.test(cat) && !cat.includes('sweater')))))
    return 'womens-tee-qa90';
  if (
    coll === 'mens-sweaters' ||
    (isMen &&
      (cat.includes('sweater') ||
        cat.includes('sweatshirt') ||
        cat.includes('cardigan') ||
        ((cat.includes('hoodie') || cat.includes('fleece')) && !cat.includes('jacket'))))
  )
    return 'mens-sweater-qa90';
  if (
    coll === 'womens-sweaters' ||
    (isWomen && (cat.includes('sweater') || cat.includes('cardigan')))
  )
    return 'womens-sweater-qa90';
  if (coll === 'mens-bottoms' && isMen && !cat.includes('jean') && !u.includes('/jeans'))
    return 'mens-bottoms-qa90';
  if (
    coll === 'mens-outerwear' ||
    coll === 'womens-outerwear' ||
    (isMen &&
      (cat.includes('jacket') ||
        cat.includes('coat') ||
        cat.includes('blazer') ||
        u.includes('trucker') ||
        /(?:^|[-/])jkt(?:[-/]|$)/.test(u) ||
        u.includes('otwr'))) ||
    (isWomen &&
      !cat.includes('sweater') &&
      (cat.includes('blazer') ||
        cat.includes('jacket') ||
        cat.includes('coat') ||
        cat.includes('vest') ||
        /(?:^|\/|-)vest(?:-|$|\?)/.test(u)))
  ) {
    return isWomen ? 'womens-outerwear-qa90' : 'mens-outerwear-qa90';
  }
  if (cat.includes('jean'))
    return isWomen ? 'womens-jeans-qa90' : 'mens-jeans-qa90';
  if (cat.includes('dress') || (isWomen && u.includes('/dress')))
    return 'womens-dress-qa90';
  if (cat.includes('skirt')) return 'womens-skirt-qa90';
  if (isWomen && (cat.includes('trouser') || cat.includes('pant')))
    return 'womens-trouser-qa90';
  if (
    isWomen &&
    (coll === 'womens-shirts' ||
      (cat.includes('> shirts >') && !cat.includes('sweatshirt')) ||
      (cat.includes('shirt') &&
        !cat.includes('t-shirt') &&
        !cat.includes('sweatshirt') &&
        coll !== 'womens-tops' &&
        !(cat.includes('top') && coll === 'womens-tops')))
  ) {
    return 'womens-shirt-qa90';
  }
  if (
    isWomen &&
    (cat.includes('blouse') ||
      (cat.includes('top') && !cat.includes('sweater') && !cat.includes('t-shirt')) ||
      (cat.includes('shirt') && coll === 'womens-tops'))
  ) {
    return 'womens-top-qa90';
  }
  const womenShorts =
    u.includes('/shorts/') ||
    /\bshorts\b/i.test(cat) ||
    (coll === 'womens-bottoms' && /\bshort\b/i.test(cat) && !/\bshirt\b/i.test(cat));
  if (isWomen && womenShorts && !/\bshirt\b/i.test(u) && !u.includes('short-sleeve')) {
    return 'womens-shorts-qa90';
  }
  const menShorts =
    u.includes('/shorts/') ||
    /\bshorts\b/i.test(cat);
  if (isMen && menShorts && !/\bshirt\b/i.test(u) && !u.includes('short-sleeve')) {
    return 'mens-shorts-qa90';
  }
  if (isMen && (cat.includes('pant') || u.includes('/pants/'))) return 'mens-pants-qa90';
  if (
    isMen &&
    /\b(swtr|sweater|pullover|pull-ls|sweatshirt|hoodie|fleece)\b/.test(u) &&
    !u.includes('tee')
  )
    return 'mens-sweater-qa90';
  if (
    isWomen &&
    (cat.includes('blazer') ||
      cat.includes('jacket') ||
      cat.includes('coat') ||
      (cat.includes('hoodie') && cat.includes('outerwear')))
  )
    return 'womens-outerwear-qa90';
  if (
    cat.includes('t-shirt') ||
    (/\btee\b/.test(u) && !/\bsweater\b/.test(u)) ||
    u.includes('t-shirt') ||
    u.includes('/tees/')
  )
    return isWomen ? 'womens-tee-qa90' : 'mens-tee-qa90';
  if (
    cat.includes('sweatshirt') ||
    cat.includes('hoodie') ||
    cat.includes('fleece') ||
    (cat.includes('outerwear') && (cat.includes('sweatshirt') || cat.includes('hoodie')))
  )
    return isMen ? 'mens-sweater-qa90' : 'womens-sweater-qa90';
  if (isMen && (cat.includes('shirt') || u.includes('oxford') || u.includes('/shirts/')))
    return 'mens-shirt-qa90';
  if (gender === 'kids') return 'kids-fashion-qa90';
  return 'generic-fashion-qa90';
}

function promptFields(promptId: string): Record<string, string> {
  const { prompts } = loadLookupTables();
  const row =
    prompts.find((p) => (p.prompt_id || '').trim() === promptId) ||
    prompts.find((p) => (p.prompt_id || '').trim() === 'generic-fashion-qa90') ||
    prompts.find((p) => (p.prompt_id || '').trim() === 'default');
  if (!row) return { 'Prompt ID': promptId };
  return {
    'Prompt ID': promptId,
    'Prompt Title': row['Prompt Title'] || '',
    'Prompt Description': row['Prompt Description'] || '',
    'Prompt Tags': row['Prompt Tags'] || '',
    'Prompt SEO title': row['Prompt SEO title'] || '',
    'Prompt SEO description': row['Prompt SEO description'] || '',
    'Prompt Image alt': row['Prompt Image alt'] || '',
    'Prompt Category': row['Prompt Category'] || '',
  };
}

/** Columns wiped on each portal run so n8n can refill scrape/AI/Shopify output. */
export const SHEET_COLUMNS_TO_CLEAR = [
  'Force browser',
  'Title',
  'Description',
  'Product image URL',
  'Competitor price',
  'Competitor currency',
  'Sizes',
  'Colors',
  'Lengths',
  'Scraped variants',
  'Variant build source',
  'Variant build count',
  'Price',
  'Inventory quantity',
  'Disclosure preset ID',
  'Disclosures',
  'Status',
  'Tags',
  'SEO title',
  'SEO description',
  'Image alt text',
  'Scrape Status',
  'Scrape method',
  'Source Product URL',
  'Source Title',
  'Source Description',
  'QA Status',
  'AI Score',
  'Overlap %',
  'QA Issues',
  'URL handle',
  'Generated Front URL',
  'Generated Back URL',
  'Generated Material URL',
  'Image views status',
  'Generated Image URL',
  'Shopify Image URL',
  'Shopify Product URL',
  'Batch run',
] as const;

/** Kept on portal RETRY so n8n can skip Photoroom + ImgBB re-upload. */
export { SHEET_IMAGE_VIEW_PRESERVE_ON_RETRY as SHEET_COLUMNS_PRESERVE_ON_RETRY } from './image-views';

/**
 * Compute sheet starter pack + which lookup rules matched (for admin preview).
 */
export async function computeProductEnrichment(
  productUrl: string,
  opts?: LookupEnrichOpts,
): Promise<{ enrichment: SheetEnrichment; matched: EnrichmentMatchTrace }> {
  await refreshLookupCache();
  const url = normalizeProductUrl(productUrl);
  const { productTypes, collections, disclosures: disclosureRows } = loadLookupTables();
  const detectedFromUrl = detectGenderFromUrl(url);
  const lookupGender = opts?.audienceGender ?? detectedFromUrl;
  const genderAmbiguous = !detectedFromUrl && !opts?.audienceGender;
  const audienceSource = opts?.audienceGender
    ? 'manual'
    : detectedFromUrl
      ? 'url'
      : 'unset';
  const searchText = buildSearchText(url, opts);
  const searchTextUrlTitle = buildSearchText(url, { title: opts?.title });
  const titleOnly = opts?.title?.trim() || '';
  const descOnly = opts?.description?.trim() || '';

  const everlaneHint = resolveEverlaneSlugHints(url, lookupGender, titleOnly);
  const typeRowFull = pickBestMapRow(productTypes, url, lookupGender, searchText, titleOnly);
  const typeRowUrlTitle = pickBestMapRow(
    productTypes,
    url,
    lookupGender,
    searchTextUrlTitle,
    titleOnly,
  );
  // Description fills gaps only — do not override a URL/title category (e.g. “Dress Code” in copy).
  const typeRow = typeRowUrlTitle ?? typeRowFull;
  const categoryFromDescription = Boolean(descOnly && typeRow && !typeRowUrlTitle);
  const ruleSearchText = categoryFromDescription ? searchText : searchTextUrlTitle;
  // Taxonomy: URL+title first; add peek/description when category needs copy (“tee” only in description).
  const taxonomySearchText = categoryFromDescription ? searchText : searchTextUrlTitle;

  const hintedFromRules = applyUrlCategoryHints(url, lookupGender, typeRow);
  const hinted = everlaneHint
    ? {
        product_type: everlaneHint.product_type,
        variant_profile: everlaneHint.variant_profile,
        collection_handle: everlaneHint.collection_handle,
      }
    : hintedFromRules;
  const usedUrlCategoryHint = Boolean(
    everlaneHint ||
      (hintedFromRules &&
        (hintedFromRules.product_type !== typeRow?.product_type ||
          hintedFromRules.collection_handle !== typeRow?.collection_handle)),
  );
  let productCategory = hinted?.product_type || typeRow?.product_type || '';
  const dressSkirt = reconcileDressSkirtCategory(
    url,
    productCategory,
    titleOnly,
    opts?.storeProductType,
  );
  const garmentReconcileNote = dressSkirt.note;
  if (dressSkirt.category !== productCategory) {
    productCategory = dressSkirt.category;
  }
  const variantProfile =
    hinted?.variant_profile || typeRow?.variant_profile || 'clothing_alpha';
  const collectionFromType =
    hinted?.collection_handle || typeRow?.collection_handle || '';

  const categoryGender = detectGenderFromProductCategory(productCategory);
  const collGender = lookupGender ?? categoryGender;
  const collRow = pickBestMapRow(collections, url, collGender, ruleSearchText, titleOnly);
  let collection = collRow?.collection_handle || collectionFromType;
  if (garmentReconcileNote) {
    const catL = productCategory.toLowerCase();
    if (catL.includes('dress')) collection = 'womens-dresses';
    else if (catL.includes('skirt')) collection = 'womens-bottoms';
  }
  if ((everlaneHint || usedUrlCategoryHint) && collectionFromType && !garmentReconcileNote) {
    collection = collectionFromType;
  }
  if (
    collectionFromType &&
    isOuterwearProductCategory(productCategory) &&
    /tops|shirts/.test(String(collection || '').toLowerCase()) &&
    /outerwear/.test(collectionFromType.toLowerCase())
  ) {
    collection = collectionFromType;
  }
  if (
    collectionFromType &&
    categoryGender &&
    collectionConflictsWithGender(collection, categoryGender)
  ) {
    collection = collectionFromType;
  }
  if (
    collectionFromType &&
    collRow?.collection_handle &&
    collectionFromType !== collRow.collection_handle
  ) {
    const catHay = productCategory.toLowerCase();
    const typeTees = collectionFromType.includes('tees');
    const mapWovenShirts =
      collRow.collection_handle.includes('shirts') && !collRow.collection_handle.includes('tees');
    const garmentIsTee =
      catHay.includes('t-shirt') ||
      (/\btee\b/.test(catHay) && !catHay.includes('sweater')) ||
      /\bt[- ]?shirt\b/.test(`${titleOnly} ${url}`.toLowerCase());
    if (garmentIsTee && typeTees && mapWovenShirts) {
      collection = collectionFromType;
    }
  }

  const vendorMatch = resolveVendorMatch(url);
  const vendor =
    vendorMatch?.vendor ||
    String(opts?.pageVendor || '').trim() ||
    '';
  const variant = resolveVariantPreset(variantProfile, productCategory, url, collection);
  const promptId = resolvePromptId(productCategory, url, lookupGender, collection);
  const prompts = promptFields(promptId);
  if (everlaneHint?.copyFacts?.length) {
    const base = prompts['Prompt Description'] || '';
    if (promptId === 'womens-sweater-qa90' || promptId === 'mens-sweater-qa90') {
      prompts['Prompt Description'] =
        `${base}\n\nEverlane sweater facts: ${everlaneHint.copyFacts.join(' ')}`.trim();
    } else if (promptId === 'womens-outerwear-qa90' || promptId === 'mens-outerwear-qa90') {
      prompts['Prompt Description'] =
        `${base}\n\nEverlane outerwear facts: ${everlaneHint.copyFacts.join(' ')}`.trim();
    } else if (
      promptId === 'mens-shirt-qa90' ||
      promptId === 'womens-shirt-qa90' ||
      promptId === 'womens-top-qa90'
    ) {
      prompts['Prompt Description'] =
        `${base}\n\nEverlane shirt facts: ${everlaneHint.copyFacts.join(' ')}`.trim();
    } else if (
      promptId === 'womens-trouser-qa90' ||
      promptId === 'mens-pants-qa90' ||
      promptId === 'mens-bottoms-qa90'
    ) {
      prompts['Prompt Description'] =
        `${base}\n\nEverlane bottoms facts: ${everlaneHint.copyFacts.join(' ')}`.trim();
    }
  }
  const usFacts = universalStandardCopyFacts(url, titleOnly, promptId);
  if (usFacts?.length) {
    const base = prompts['Prompt Description'] || '';
    prompts['Prompt Description'] =
      `${base}\n\nUniversal Standard copy facts: ${usFacts.join(' ')}`.trim();
  }
  const retailerFacts = retailerCopyFacts(url, titleOnly, promptId);
  if (retailerFacts?.length) {
    const base = prompts['Prompt Description'] || '';
    prompts['Prompt Description'] =
      `${base}\n\nRetailer copy facts: ${retailerFacts.join(' ')}`.trim();
  }
  let taxonomyTypeRow: Record<string, string> | null = typeRow;
  if (productTypeRowConflictsWithCategory(typeRow, productCategory)) {
    taxonomyTypeRow = typeRowUrlTitle;
    if (productTypeRowConflictsWithCategory(taxonomyTypeRow, productCategory)) {
      taxonomyTypeRow = null;
    }
  }
  const taxonomy = resolveShopifyCategoryWithSuggest(
    taxonomyTypeRow,
    productCategory,
    url,
    taxonomySearchText,
    lookupGender,
  );
  const shopifyCategoryGid = taxonomy.gid;
  const disclosureSearch = [url, productCategory, opts?.title, opts?.description]
    .filter(Boolean)
    .join(' ');
  const disclosure = resolveDisclosureFromLibrary(
    disclosureRows,
    disclosureSearch,
    variantProfile,
    {
      variantPresetId: variant.variantPresetId,
      collection,
      productCategory,
    },
  );

  const out: SheetEnrichment = {
    'Product URL': url,
    Vendor: vendor,
    'Product category': productCategory,
    Type: productCategory,
    'Variant profile': variantProfile,
    'Variant preset ID': variant.variantPresetId,
    'Option 1 name': variant.option1Name,
    'Option 1 values': variant.option1Values,
    'Option 2 name': variant.option2Name,
    'Option 2 values': variant.option2Values,
    'Option 3 name': variant.option3Name,
    'Option 3 values': variant.option3Values,
    Collection: collection,
    'Target audience': lookupGender
      ? lookupGender.charAt(0).toUpperCase() + lookupGender.slice(1)
      : '',
    'Shopify Category': shopifyCategoryGid,
    'Disclosure preset ID': disclosure.presetId,
    Disclosures: disclosure.disclosures,
    ...prompts,
    'Batch run': '',
  };

  for (const col of SHEET_COLUMNS_TO_CLEAR) {
    if (col in out) continue;
    out[col] = '';
  }

  if (opts?.title?.trim()) out['Source Title'] = opts.title.trim();
  if (opts?.description?.trim()) out['Source Description'] = opts.description.trim();

  return {
    enrichment: out,
    matched: {
      lookupSource: cacheSource,
      urlGender: lookupGender,
      detectedFromUrl,
      audienceGender: lookupGender,
      genderAmbiguous,
      audienceSource,
      searchText,
      taxonomySearchText,
      vendor: vendorMatch,
      productTypeRule: typeRow,
      usedUrlCategoryHint,
      collectionRule: collRow,
      variantPresetId: variant.variantPresetId,
      promptId,
      shopifyCategoryGid,
      shopifyCategoryName: taxonomy.taxonomyName,
      shopifyCategoryPath: taxonomy.taxonomyPath,
      taxonomySource: taxonomy.taxonomySource,
      taxonomyIndexScore: taxonomy.indexScore,
      disclosurePresetId: disclosure.presetId,
      everlaneSlugTokens: everlaneHint?.slugTokens ?? [],
      urlHintReason: everlaneHint?.reason || (usedUrlCategoryHint ? 'URL category hint' : ''),
      ruleKeywordInUrl:
        typeRow?.keyword &&
        keywordMatches(typeRow.keyword, 'url', searchText, url, titleOnly)
          ? typeRow.keyword
          : collRow?.keyword &&
              keywordMatches(collRow.keyword, 'url', searchText, url, titleOnly)
            ? collRow.keyword
            : '',
      ruleKeywordInTitle:
        typeRow?.keyword &&
        keywordMatches(typeRow.keyword, 'title', searchText, url, titleOnly)
          ? typeRow.keyword
          : '',
      categoryFromDescription,
      garmentReconcileNote: garmentReconcileNote || undefined,
    },
  };
}

/** Mirror sheet formula lookups: vendor, category, variants, collection, prompt library. */
export async function enrichProductUrl(
  productUrl: string,
  opts?: LookupEnrichOpts,
): Promise<SheetEnrichment> {
  return (await computeProductEnrichment(productUrl, opts)).enrichment;
}
