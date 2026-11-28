'use client';

import { LookupCollapsible } from './LookupCollapsible';
import styles from './portal.module.css';

type Props = {
  lookupSource: 'db' | 'csv';
  seededInDb: boolean;
};

export function LookupHelpPanel({ lookupSource, seededInDb }: Props) {
  return (
    <LookupCollapsible title="How lookups help when scrape fails" defaultOpen>
      <p className={styles.lookupHelpText}>
        When you click <strong>Run</strong>, the portal fills the sheet <em>starter pack</em> from the KMS
        tables — before the processing engine handles the URL. That pack sets Vendor, Type, Collection,
        variant sizes/colors, AI Prompt ID, and Shopify taxonomy from the <strong>URL</strong> (and optional
        title/description).
      </p>
      <ol className={styles.lookupHelpList}>
        <li>
          <strong>Lookups / KMS</strong> — guess product family from URL keywords so the row is never empty.
        </li>
        <li>
          <strong>Scrape</strong> — tries to replace guesses with real title, price, image, variants.
        </li>
        <li>
          <strong>If scrape is thin or blocked</strong> — sheet still has Type, variants, prompt, taxonomy;
          AI + Shopify can still run.
        </li>
        <li>
          <strong>After Shopify create</strong> — engine writes back Type and Shopify URL on the sheet.
        </li>
      </ol>
      <p className={styles.lookupHelpMeta}>
        Live source:{' '}
        <span className={styles.lookupPill}>{lookupSource === 'db' ? 'Postgres' : 'CSV files'}</span>
        {!seededInDb && (
          <span className={styles.lookupWarn}>
            {' '}
            — run seed once on Render:{' '}
            <code className={styles.lookupCode}>npx tsx ../../scripts/seed-portal-lookups.ts</code>
          </span>
        )}
        {lookupSource === 'db' && (
          <span className={styles.lookupWarn}>
            {' '}
            — Postgres is used at Run time. Empty Vendor / Prompt Title with good row counts → re-seed from
            repo CSV (stale columns in DB).
          </span>
        )}
      </p>
    </LookupCollapsible>
  );
}