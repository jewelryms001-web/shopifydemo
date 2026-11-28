'use client';

import type { ReactNode } from 'react';
import styles from './portal.module.css';

type Props = {
  title: string;
  badge?: string;
  /** Open by default when true */
  defaultOpen?: boolean;
  tone?: 'default' | 'warn' | 'danger';
  children: ReactNode;
};

export function LookupCollapsible({
  title,
  badge,
  defaultOpen = false,
  tone = 'default',
  children,
}: Props) {
  const toneClass =
    tone === 'warn'
      ? styles.lookupCollapseWarn
      : tone === 'danger'
        ? styles.lookupCollapseDanger
        : '';
  return (
    <details className={`${styles.lookupCollapse} ${toneClass}`} open={defaultOpen}>
      <summary className={styles.lookupCollapseSummary}>
        <span className={styles.lookupCollapseTitle}>{title}</span>
        {badge ? <span className={styles.lookupPill}>{badge}</span> : null}
      </summary>
      <div className={styles.lookupCollapseBody}>{children}</div>
    </details>
  );
}