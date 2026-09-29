'use client';

import { ExternalLink } from 'lucide-react';
import type { ProductRecord } from '@/lib/product-types';
import {
  formatProductFieldValue,
  isHttpFieldValue,
  PRODUCT_FIELD_GROUPS,
} from '@/lib/product-field-groups';
import { VariantProvenanceBanner } from './VariantProvenanceBanner';
import styles from './portal.module.css';

type Props = {
  product: ProductRecord;
  defaultOpenGroup?: string;
};

export function ProductSnapshotFields({
  product,
  defaultOpenGroup = 'Listing copy',
}: Props) {
  return (
    <section className={styles.fieldStack} aria-label="Snapshot fields">
      <VariantProvenanceBanner product={product} />
      {PRODUCT_FIELD_GROUPS.map((group) => (
        <details key={group.title} className={styles.fieldGroup} open={group.title === defaultOpenGroup}>
          <summary className={styles.fieldGroupTitle}>{group.title}</summary>
          <dl className={styles.fieldGrid}>
            {group.fields.map(({ key, label, multiline, link }) => {
              const raw = formatProductFieldValue(product, key);
              const isLink = link && raw !== '—' && isHttpFieldValue(raw);
              return (
                <div key={key} className={multiline ? styles.fieldRowWide : styles.fieldRow}>
                  <dt>{label}</dt>
                  <dd>
                    {isLink ? (
                      <a
                        className={styles.historyExternalLink}
                        href={raw}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {raw.length > 72 ? `${raw.slice(0, 72)}…` : raw}
                        <ExternalLink size={12} aria-hidden />
                      </a>
                    ) : (
                      raw
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        </details>
      ))}
    </section>
  );
}
