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
      message: `Missing critical field: ${k} — fix KMS row or add title before Run.`,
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