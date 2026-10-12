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
  variantPresetId?: string;
  promptId?: string;
  disclosurePresetId?: string;
};

type InputsUsed = {
  title?: string;
  description?: string;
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
          <p className={styles.lookupMono}>
            <strong>Description used for rules:</strong>{' '}
            {inputsUsed.description.length > 200
              ? `${inputsUsed.description.slice(0, 200)}…`
              : inputsUsed.description}
            {inputsUsed.descriptionFromPeek ? ' (from page peek)' : ''}
          </p>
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

      {matched.searchText && (
        <p className={styles.lookupMono}>
          <strong>Lookup search text:</strong> {matched.searchText}
        </p>
      )}
    </div>
  );
}
