'use client';

import { LOOKUP_PREVIEW_SECTIONS } from '@/lib/lookup-preview-fields';
import styles from './portal.module.css';

type Matched = {
  detectedFromUrl?: string | null;
  audienceGender?: string | null;
  audienceSource?: string;
  genderAmbiguous?: boolean;
  productTypeRule?: Record<string, string> | null;
  usedUrlCategoryHint?: boolean;
  collectionRule?: Record<string, string> | null;
  shopifyCategoryGid?: string;
  shopifyCategoryName?: string;
  shopifyCategoryPath?: string;
  taxonomySource?: string;
  taxonomyIndexScore?: number | null;
  searchText?: string;
  taxonomySearchText?: string;
  vendor?: { domain?: string; vendor?: string } | null;
  variantPresetId?: string;
  promptId?: string;
  disclosurePresetId?: string;
};

type InputsUsed = {
  title?: string;
  description?: string;
  descriptionCharCount?: number;
  peekDescriptionCap?: number;
  titleFromPeek?: boolean;
  descriptionFromPeek?: boolean;
};

type Props = {
  starterPack: Record<string, string>;
  matched: Matched;
  title?: string;
  missingKeys?: string[];
  missingCriticalKeys?: string[];
  inputsUsed?: InputsUsed;
  lookupSource?: 'db' | 'csv';
};

function displayValue(key: string, pack: Record<string, string>, matched: Matched): string {
  if (key === 'Shopify Category') {
    const gid = pack['Shopify Category'] || matched.shopifyCategoryGid || '';
    const name = matched.shopifyCategoryName || '';
    if (name && gid) return `${name} · ${gid}`;
    return gid || name || '';
  }
  if (key === 'Product category') {
    return pack['Product category'] || pack.Type || '';
  }
  if (key === 'Type') {
    return pack.Type || pack['Product category'] || '';
  }
  if (key === 'Prompt ID') {
    return pack['Prompt ID'] || matched.promptId || '';
  }
  if (key === 'Variant preset ID') {
    return pack['Variant preset ID'] || matched.variantPresetId || '';
  }
  if (key === 'Disclosure preset ID') {
    return pack['Disclosure preset ID'] || matched.disclosurePresetId || '';
  }
  return pack[key] || '';
}

function isLongPromptKey(key: string) {
  return key.startsWith('Prompt ') && key !== 'Prompt ID';
}

function lookupPackMismatch(pack: Record<string, string>, matched: Matched): string[] {
  const warnings: string[] = [];
  const cat = (pack['Product category'] || pack.Type || '').toLowerCase();
  const coll = (pack.Collection || '').toLowerCase();
  const typeColl = matched.productTypeRule?.collection_handle?.toLowerCase() || '';
  const mapColl = matched.collectionRule?.collection_handle?.toLowerCase() || '';
  const outerwearCat = /outerwear|jacket|coat|blazer/.test(cat);
  if (outerwearCat && (coll.includes('tops') || coll.includes('shirts'))) {
    warnings.push(
      'Category is outerwear but Collection is tops/shirts — check slug keywords (e.g. swtr vs jkt) or add a CSV rule.',
    );
  }
  if (mapColl && typeColl && mapColl !== typeColl && !matched.usedUrlCategoryHint) {
    warnings.push(
      `Collection map (${mapColl}) disagrees with product-type row (${typeColl}) — outerwear override may apply.`,
    );
  }
  if (
    matched.variantPresetId &&
    pack['Disclosure preset ID'] &&
    matched.variantPresetId !== pack['Disclosure preset ID']
  ) {
    warnings.push(
      `Variant preset (${matched.variantPresetId}) ≠ Disclosure preset (${pack['Disclosure preset ID']}).`,
    );
  }
  return warnings;
}

export function LookupPreviewResult({
  starterPack,
  matched,
  title = 'Would write on Run (portal lookup pack)',
  missingKeys = [],
  missingCriticalKeys = [],
  inputsUsed,
  lookupSource,
}: Props) {
  const pack = starterPack;

  return (
    <div className={styles.lookupPreviewResult}>
      <h3 className={styles.lookupSubheading}>
        {title}
        {lookupSource && (
          <span className={styles.lookupPill} style={{ marginLeft: '0.5rem' }}>
            lookups: {lookupSource === 'db' ? 'Postgres' : 'CSV (data/)'}
          </span>
        )}
      </h3>

      <div className={styles.lookupPreviewHighlight}>
        <p>
          <strong>Target audience:</strong>{' '}
          {pack['Target audience'] ||
            (matched.audienceGender
              ? matched.audienceGender.charAt(0).toUpperCase() + matched.audienceGender.slice(1)
              : '—')}
          {matched.audienceSource === 'url' && matched.detectedFromUrl
            ? ' (from URL)'
            : matched.audienceSource === 'manual'
              ? ' (you selected)'
              : matched.audienceSource === 'page'
                ? ' (guessed from page title)'
                : ''}
        </p>
        {inputsUsed?.title && (
          <p className={styles.lookupMono}>
            <strong>Title used for rules:</strong> {inputsUsed.title}
            {inputsUsed.titleFromPeek ? ' (from page peek)' : ''}
          </p>
        )}
        {inputsUsed?.description && (
          <div className={styles.lookupMono}>
            <strong>Description used for rules</strong>
            {inputsUsed.descriptionFromPeek ? ' (from page peek)' : ''}
            {inputsUsed.descriptionCharCount != null && (
              <span>
                {' '}
                — {inputsUsed.descriptionCharCount} chars
                {inputsUsed.peekDescriptionCap
                  ? ` (peek cap ${inputsUsed.peekDescriptionCap}; paste more in Product tab to extend)`
                  : ''}
              </span>
            )}
            <details className={styles.lookupDetails}>
              <summary>Show full text used for matching</summary>
              <p className={styles.lookupPreWrap}>{inputsUsed.description}</p>
            </details>
          </div>
        )}
        {!inputsUsed?.title && (
          <p className={styles.lookupWarn}>
            No title in preview — add optional title (or Run with peek) so dress/jeans/shirt keyword rules
            can match.
          </p>
        )}
        {matched.genderAmbiguous && (
          <p className={styles.audienceWarn}>URL gender ambiguous — manual audience required to Run.</p>
        )}
      </div>

      {missingCriticalKeys.length > 0 && (
        <p className={styles.lookupError}>
          Missing critical fields: {missingCriticalKeys.join(', ')} — fix lookup tables or add title before
          Run.
        </p>
      )}

      {missingKeys.length > 0 && missingCriticalKeys.length < missingKeys.length && (
        <p className={styles.lookupWarn}>
          Also empty: {missingKeys.filter((k) => !missingCriticalKeys.includes(k)).join(', ')}
        </p>
      )}

      {LOOKUP_PREVIEW_SECTIONS.map((section) => (
        <div key={section.id} className={styles.lookupPreviewSection}>
          <h4 className={styles.lookupSectionTitle}>{section.label}</h4>
          <dl className={styles.lookupDl}>
            {section.keys.map((key) => {
              const value = displayValue(key, pack, matched).trim();
              const empty = !value;
              return (
                <div
                  key={key}
                  className={`${styles.lookupDlRow}${empty ? ` ${styles.lookupDlRowMissing}` : ''}`}
                >
                  <dt>{key}</dt>
                  <dd>
                    {empty ? (
                      <span className={styles.lookupMissing}>— empty —</span>
                    ) : isLongPromptKey(key) ? (
                      <span className={styles.lookupPromptText} title={value}>
                        {value}
                      </span>
                    ) : key === 'Shopify Category' && matched.shopifyCategoryPath ? (
                      <>
                        <span className={styles.lookupTaxName}>
                          {matched.shopifyCategoryName || value}
                        </span>
                        <span className={styles.lookupTaxPath}>{matched.shopifyCategoryPath}</span>
                        {pack['Shopify Category'] && (
                          <code className={styles.lookupMono}>{pack['Shopify Category']}</code>
                        )}
                        {matched.taxonomySource && (
                          <span className={styles.lookupPill}>source: {matched.taxonomySource}</span>
                        )}
                      </>
                    ) : (
                      value
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>
      ))}

      <h4 className={styles.lookupSectionTitle}>Rules that matched</h4>
      <ul className={styles.lookupMatchList}>
        <li>
          Vendor:{' '}
          {matched.vendor?.vendor
            ? `${matched.vendor.vendor} (${matched.vendor.domain})`
            : 'none — add domain row'}
        </li>
        <li>
          Product type rule:{' '}
          {matched.productTypeRule?.keyword
            ? `keyword “${matched.productTypeRule.keyword}” (priority ${matched.productTypeRule.priority ?? '?'}) → ${matched.productTypeRule.product_type}`
            : matched.usedUrlCategoryHint
              ? 'URL hint (e.g. /dress/)'
              : 'none'}
        </li>
        <li>
          Collection rule:{' '}
          {matched.collectionRule?.keyword
            ? `“${matched.collectionRule.keyword}” → ${matched.collectionRule.collection_handle}`
            : 'from product type row or hint'}
        </li>
        {matched.taxonomyIndexScore != null && (
          <li>Taxonomy index score: {matched.taxonomyIndexScore}</li>
        )}
      </ul>

      {lookupPackMismatch(pack, matched).map((w) => (
        <p key={w} className={styles.lookupWarn}>
          {w}
        </p>
      ))}

      {(matched.searchText || matched.taxonomySearchText) && (
        <div className={styles.lookupMono}>
          <strong>Text fed to matchers</strong>
          <details className={styles.lookupDetails}>
            <summary>Rule search (URL + title + description)</summary>
            <p className={styles.lookupPreWrap}>{matched.searchText}</p>
          </details>
          {matched.taxonomySearchText && matched.taxonomySearchText !== matched.searchText && (
            <details className={styles.lookupDetails}>
              <summary>Taxonomy search (URL + title only)</summary>
              <p className={styles.lookupPreWrap}>{matched.taxonomySearchText}</p>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
