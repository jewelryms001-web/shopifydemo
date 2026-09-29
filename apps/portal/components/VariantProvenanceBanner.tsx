'use client';

import type { ProductRecord } from '@/lib/product-types';
import {
  resolveVariantBuildPlan,
  variantBuildSourceLabel,
} from '@/lib/variant-source';
import styles from './portal.module.css';

type Props = {
  product: ProductRecord;
};

export function VariantProvenanceBanner({ product }: Props) {
  const plan = resolveVariantBuildPlan(product);
  const activeSource = product.variantBuildSource || plan.source;
  const activeCount = product.variantBuildCount ?? plan.shopifyVariantCount;
  const label = variantBuildSourceLabel(activeSource);

  return (
    <div className={styles.variantProvenanceBanner} role="status">
      <p className={styles.variantProvenanceLead}>
        <strong>Shopify variants:</strong> {label} · {activeCount} row
        {activeCount === 1 ? '' : 's'}
      </p>
      <p className={styles.variantProvenanceMeta}>
        Portal preset <code>{plan.portalPreset.variantPresetId || '—'}</code> (
        {plan.portalPresetComboCount} combos) · Scrape matrix{' '}
        {plan.scrapedVariantRowCount} rows
      </p>
      <p className={styles.variantProvenanceHint}>{product.variantBuildSummary || plan.summary}</p>
    </div>
  );
}
