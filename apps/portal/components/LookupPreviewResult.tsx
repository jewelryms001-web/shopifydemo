'use client';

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

type Props = {
  starterPack: Record<string, string>;
  matched: Matched;
  title?: string;
};

export function LookupPreviewResult({ starterPack, matched, title = 'Would write on Run' }: Props) {
  const gid = matched.shopifyCategoryGid || starterPack['Shopify Category'] || '';
  const taxName = matched.shopifyCategoryName || '—';
  const taxPath = matched.shopifyCategoryPath || '';

  return (
    <div className={styles.lookupPreviewResult}>
      <h3 className={styles.lookupSubheading}>{title}</h3>

      <div className={styles.lookupPreviewHighlight}>
        <p>
          <strong>Target audience:</strong>{' '}
          {starterPack['Target audience'] ||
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
        {matched.genderAmbiguous && (
          <p className={styles.audienceWarn}>URL gender ambiguous — manual audience required to Run.</p>
        )}
      </div>

      <dl className={styles.lookupDl}>
        <div className={styles.lookupDlRow}>
          <dt>Type / Product category</dt>
          <dd>{starterPack.Type || starterPack['Product category'] || '—'}</dd>
        </div>
        <div className={styles.lookupDlRow}>
          <dt>Collection</dt>
          <dd>{starterPack.Collection || '—'}</dd>
        </div>
        <div className={styles.lookupDlRow}>
          <dt>Shopify taxonomy</dt>
          <dd>
            <span className={styles.lookupTaxName}>{taxName}</span>
            {taxPath && <span className={styles.lookupTaxPath}>{taxPath}</span>}
            {gid && <code className={styles.lookupMono}>{gid}</code>}
            {matched.taxonomySource && (
              <span className={styles.lookupPill}>source: {matched.taxonomySource}</span>
            )}
          </dd>
        </div>
        {matched.searchText && (
          <div className={styles.lookupDlRow}>
            <dt>Lookup search text</dt>
            <dd className={styles.lookupMono}>{matched.searchText}</dd>
          </div>
        )}
        <div className={styles.lookupDlRow}>
          <dt>Variant preset</dt>
          <dd>{starterPack['Variant preset ID'] || matched.variantPresetId || '—'}</dd>
        </div>
        <div className={styles.lookupDlRow}>
          <dt>Prompt ID</dt>
          <dd>{starterPack['Prompt ID'] || matched.promptId || '—'}</dd>
        </div>
        <div className={styles.lookupDlRow}>
          <dt>Disclosures preset</dt>
          <dd>{starterPack['Disclosure preset ID'] || matched.disclosurePresetId || '—'}</dd>
        </div>
      </dl>
    </div>
  );
}
