/** Human-readable misalignment between lookup pack fields (preview + Run). */

type Matched = {
  productTypeRule?: Record<string, string> | null;
  usedUrlCategoryHint?: boolean;
  collectionRule?: Record<string, string> | null;
  variantPresetId?: string;
  promptId?: string;
  disclosurePresetId?: string;
  shopifyCategoryPath?: string;
  shopifyCategoryGid?: string;
  taxonomySource?: string;
  taxonomyIndexScore?: number | null;
  urlHintReason?: string;
  everlaneSlugTokens?: string[];
  categoryFromDescription?: boolean;
};

export type LookupAlignmentIssue = {
  severity: 'error' | 'warn' | 'info';
  message: string;
  /** Starter-pack field keys to highlight */
  fields?: string[];
};

function bucketFromCollection(handle: string): string {
  const c = handle.toLowerCase();
  if (c.includes('sweater')) return 'sweaters';
  if (c.includes('outerwear')) return 'outerwear';
  if (c.includes('tees')) return 'tees';
  if (c.includes('tops') || c.includes('shirts')) return 'tops';
  if (c.includes('bottoms') || c.includes('pants')) return 'bottoms';
  if (c.includes('dress')) return 'dresses';
  if (c.includes('shoe')) return 'shoes';
  if (c.includes('intimates')) return 'intimates';
  return '';
}

function bucketFromPromptId(promptId: string): string {
  const p = promptId.toLowerCase();
  if (p.includes('outerwear') || p.includes('blazer')) return 'outerwear';
  if (p.includes('knit')) return 'sweaters';
  if (p.includes('top') || p.includes('shirt') || p.includes('tee') || p.includes('blouse')) return 'tops';
  if (p.includes('jeans') || p.includes('trouser') || p.includes('pants') || p.includes('shorts') || p.includes('skirt'))
    return 'bottoms';
  if (p.includes('dress')) return 'dresses';
  return '';
}

function bucketFromCategory(cat: string): string {
  const c = cat.toLowerCase();
  if (c.includes('sweater') || c.includes('cardigan')) return 'sweaters';
  if (c.includes('dress')) return 'dresses';
  if (c.includes('skirt') || c.includes('short')) return 'bottoms';
  if (c.includes('jean') || c.includes('pant') || c.includes('trouser') || c.includes('jogger'))
    return 'bottoms';
  if (c.includes('intimate') || c.includes('bra')) return 'intimates';
  if (c.includes('jacket') || c.includes('coat') || c.includes('blazer') || c.includes('outerwear'))
    return 'outerwear';
  if (c.includes('t-shirt') || c.includes('tee')) return 'tees';
  if (c.includes('shirt') || c.includes('blouse') || c.includes('top')) return 'tops';
  return '';
}

function taxonomyConflictsCategory(path: string, cat: string): boolean {
  const p = path.toLowerCase();
  const b = bucketFromCategory(cat);
  if (!b || !p) return false;
  if (b === 'sweaters' && !p.includes('sweater') && (p.includes('t-shirt') || p.includes('shirts >')))
    return true;
  if (b === 'bottoms' && p.includes('sweater')) return true;
  if (b === 'outerwear' && (p.includes('sweater') && !cat.toLowerCase().includes('hoodie'))) return false;
  if (b === 'dresses' && !p.includes('dress')) return true;
  if (b === 'tees' && !p.includes('t-shirt') && !p.includes('tee')) return true;
  return false;
}

export function collectLookupAlignmentIssues(
  pack: Record<string, string>,
  matched: Matched,
  missingCriticalKeys: string[],
): LookupAlignmentIssue[] {
  const issues: LookupAlignmentIssue[] = [];

  for (const k of missingCriticalKeys) {
    issues.push({
      severity: 'error',
      message: `We could not fill “${k}” — no keyword matched in URL, title, or description. Add a KMS row or paste a title.`,
      fields: [k],
    });
  }

  if (!matched.productTypeRule?.keyword && matched.collectionRule?.keyword) {
    issues.push({
      severity: 'error',
      message:
        'Collection matched but product category did not — Postgres “Product type” KMS is likely empty. Re-seed: cd apps/portal && npx tsx ../../scripts/seed-portal-lookups.ts',
      fields: ['Product category', 'Collection'],
    });
  }

  const cat = (pack['Product category'] || pack.Type || '').trim();
  const coll = pack.Collection || '';
  const promptId = pack['Prompt ID'] || matched.promptId || '';
  const variantPreset = pack['Variant preset ID'] || matched.variantPresetId || '';
  const disclosurePreset = pack['Disclosure preset ID'] || matched.disclosurePresetId || '';
  const taxonomyPath = matched.shopifyCategoryPath || '';
  const gid = pack['Shopify Category'] || matched.shopifyCategoryGid || '';

  if (cat && !gid) {
    issues.push({
      severity: 'error',
      message: `No Shopify taxonomy GID — keyword “${matched.productTypeRule?.shopify_taxonomy_keyword || '?'}" did not map, and the fuzzy index had nothing allowed${matched.taxonomyIndexScore != null ? ` (best score ${matched.taxonomyIndexScore})` : ''}. Add a taxonomy keyword in KMS or fix the product-type row.`,
      fields: ['Shopify Category', 'Product category'],
    });
  }

  if (gid && taxonomyPath && taxonomyConflictsCategory(taxonomyPath, cat)) {
    issues.push({
      severity: 'error',
      message: `Shopify taxonomy (“${taxonomyPath.split(' > ').pop()}”) does not match product category (“${cat.split(' > ').pop()}”) — a broad keyword or index score may have won. Check URL slug (swtr/jkt) and KMS priority.`,
      fields: ['Shopify Category', 'Product category', 'Product URL'],
    });
  }

  const catBucket = bucketFromCategory(cat);
  const collBucket = bucketFromCollection(coll);
  const promptBucket = bucketFromPromptId(promptId);

  if (catBucket === 'sweaters' && collBucket === 'tops') {
    issues.push({
      severity: 'error',
      message:
        'Product category is sweater/knit but Collection is womens-tops — use womens-sweaters (Everlane swtr slug) or fix priority so “top” does not win.',
      fields: ['Product category', 'Collection'],
    });
  }

  if (collBucket && promptBucket && collBucket !== promptBucket && promptBucket !== 'knit') {
    issues.push({
      severity: 'warn',
      message: `Collection “${coll}” and Prompt “${promptId}” are different families — QA copy may not match where the product is filed.`,
      fields: ['Collection', 'Prompt ID'],
    });
  }

  if (/outerwear|jacket|coat|blazer/.test(cat.toLowerCase()) && (coll.includes('tops') || coll.includes('shirts'))) {
    issues.push({
      severity: 'warn',
      message:
        'Outerwear category but tops/shirts collection — check Everlane slug (jkt vs swtr vs btdn).',
      fields: ['Product category', 'Collection'],
    });
  }

  const typeColl = matched.productTypeRule?.collection_handle || '';
  const mapColl = matched.collectionRule?.collection_handle || '';
  if (mapColl && typeColl && mapColl !== typeColl && !matched.usedUrlCategoryHint) {
    issues.push({
      severity: 'info',
      message: `Two rules disagree: product-type row → “${typeColl}”, collection map → “${mapColl}”. Engine kept the safer override.`,
      fields: ['Collection'],
    });
  }

  if (variantPreset && disclosurePreset && variantPreset !== disclosurePreset) {
    issues.push({
      severity: 'warn',
      message: `Variant preset (${variantPreset}) and disclosure preset (${disclosurePreset}) differ — usually they should match for the same garment family.`,
      fields: ['Variant preset ID', 'Disclosure preset ID'],
    });
  }

  if (matched.everlaneSlugTokens?.length) {
    issues.push({
      severity: 'info',
      message: `Everlane slug tokens: ${matched.everlaneSlugTokens.join(', ')}${matched.urlHintReason ? ` — ${matched.urlHintReason}` : ''}`,
      fields: ['Product URL', 'Collection', 'Product category'],
    });
  }

  if (matched.categoryFromDescription) {
    issues.push({
      severity: 'info',
      message:
        'Product category matched from description (or peek text) — URL/title alone were not enough. Shopify taxonomy also used that text.',
      fields: ['Product category', 'Description', 'Shopify Category'],
    });
  }

  return issues;
}

/** Highlight specific starter-pack fields in the preview UI */
export function lookupFieldHighlights(
  pack: Record<string, string>,
  matched: Matched,
  missingCriticalKeys: string[],
): Record<string, 'error' | 'warn'> {
  const hi: Record<string, 'error' | 'warn'> = {};
  const issues = collectLookupAlignmentIssues(pack, matched, missingCriticalKeys);
  for (const issue of issues) {
    for (const f of issue.fields || []) {
      if (issue.severity === 'error') hi[f] = 'error';
      else if (issue.severity === 'warn' && hi[f] !== 'error') hi[f] = 'warn';
    }
  }
  for (const k of missingCriticalKeys) hi[k] = 'error';
  if (!(pack['Product category'] || pack.Type || '').trim()) {
    hi['Product category'] = 'error';
    hi.Type = 'error';
  }
  return hi;
}