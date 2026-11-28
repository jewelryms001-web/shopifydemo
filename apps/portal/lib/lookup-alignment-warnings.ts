/** Human-readable misalignment between lookup pack fields (preview + Run). */

type Matched = {
  productTypeRule?: Record<string, string> | null;
  usedUrlCategoryHint?: boolean;
  collectionRule?: Record<string, string> | null;
  variantPresetId?: string;
  promptId?: string;
  disclosurePresetId?: string;
};

export type LookupAlignmentIssue = {
  severity: 'error' | 'warn' | 'info';
  message: string;
};

function bucketFromCollection(handle: string): string {
  const c = handle.toLowerCase();
  if (c.includes('outerwear')) return 'outerwear';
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
  if (p.includes('top') || p.includes('shirt') || p.includes('tee') || p.includes('blouse')) return 'tops';
  if (p.includes('jeans') || p.includes('trouser') || p.includes('pants') || p.includes('shorts') || p.includes('skirt'))
    return 'bottoms';
  if (p.includes('dress')) return 'dresses';
  if (p.includes('knit')) return 'knit';
  return '';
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
      message: `“${k}” is blank — add a KMS keyword row or paste a title so rules can match.`,
    });
  }

  if (!matched.productTypeRule?.keyword && matched.collectionRule?.keyword) {
    issues.push({
      severity: 'error',
      message:
        'Collection matched but product category did not — your Postgres “Product type” table is probably empty or out of date. Run seed: npx tsx scripts/seed-portal-lookups.ts (from apps/portal).',
    });
  }

  const cat = (pack['Product category'] || pack.Type || '').toLowerCase();
  const coll = pack.Collection || '';
  const promptId = pack['Prompt ID'] || matched.promptId || '';
  const variantPreset = pack['Variant preset ID'] || matched.variantPresetId || '';
  const disclosurePreset = pack['Disclosure preset ID'] || matched.disclosurePresetId || '';

  const collBucket = bucketFromCollection(coll);
  const promptBucket = bucketFromPromptId(promptId);

  if (collBucket && promptBucket && collBucket !== promptBucket && promptBucket !== 'knit') {
    issues.push({
      severity: 'warn',
      message: `Collection (${coll}) does not match Prompt ID family (${promptId}). QA rules may fight the collection handle.`,
    });
  }

  if (/outerwear|jacket|coat|blazer/.test(cat) && (coll.includes('tops') || coll.includes('shirts'))) {
    issues.push({
      severity: 'warn',
      message:
        'Product category is outerwear but Collection is tops/shirts — slug keywords may be wrong (e.g. swtr vs jkt).',
    });
  }

  const typeColl = matched.productTypeRule?.collection_handle || '';
  const mapColl = matched.collectionRule?.collection_handle || '';
  if (mapColl && typeColl && mapColl !== typeColl && !matched.usedUrlCategoryHint) {
    issues.push({
      severity: 'info',
      message: `Collection map picked “${mapColl}” but product-type row says “${typeColl}” — override logic may have applied.`,
    });
  }

  if (variantPreset && disclosurePreset && variantPreset !== disclosurePreset) {
    issues.push({
      severity: 'warn',
      message: `Variant preset (${variantPreset}) ≠ Disclosure preset (${disclosurePreset}).`,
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
  for (const k of missingCriticalKeys) hi[k] = 'error';
  if (!(pack['Product category'] || pack.Type || '').trim()) {
    hi['Product category'] = 'error';
    hi.Type = 'error';
  }
  const coll = pack.Collection || '';
  const promptId = pack['Prompt ID'] || matched.promptId || '';
  const collBucket = bucketFromCollection(coll);
  const promptBucket = bucketFromPromptId(promptId);
  if (collBucket && promptBucket && collBucket !== promptBucket && promptBucket !== 'knit') {
    hi.Collection = 'warn';
    hi['Prompt ID'] = 'warn';
  }
  const variantPreset = pack['Variant preset ID'] || matched.variantPresetId || '';
  const disclosurePreset = pack['Disclosure preset ID'] || matched.disclosurePresetId || '';
  if (variantPreset && disclosurePreset && variantPreset !== disclosurePreset) {
    hi['Variant preset ID'] = 'warn';
    hi['Disclosure preset ID'] = 'warn';
  }
  return hi;
}