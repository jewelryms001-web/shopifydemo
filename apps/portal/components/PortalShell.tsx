'use client';

import { KeyRound, Package, Workflow } from 'lucide-react';
import { useState } from 'react';
import { CredentialsTab } from './CredentialsTab';
import { ProductTab } from './ProductTab';
import { WorkflowTab } from './WorkflowTab';
import styles from './portal.module.css';

type Tab = 'product' | 'workflow' | 'credentials';

export function PortalShell() {
  const [tab, setTab] = useState<Tab>('product');

  return (
    <div className={styles.shellWide}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <span className={styles.brandMark} aria-hidden>
            <Package size={18} strokeWidth={2.4} />
          </span>
          <div>
            <h1 className={styles.title}>Product Add</h1>
            <p className={styles.subtitle}>URL → scrape → AI copy → Shopify draft</p>
          </div>
        </div>
      </header>

      <nav className={styles.tabs} aria-label="Main">
        <button
          type="button"
          className={tab === 'product' ? styles.tabActive : styles.tab}
          onClick={() => setTab('product')}
        >
          <Package size={16} aria-hidden />
          Product
        </button>
        <button
          type="button"
          className={tab === 'workflow' ? styles.tabActive : styles.tab}
          onClick={() => setTab('workflow')}
        >
          <Workflow size={16} aria-hidden />
          Run
        </button>
        <button
          type="button"
          className={tab === 'credentials' ? styles.tabActive : styles.tab}
          onClick={() => setTab('credentials')}
        >
          <KeyRound size={16} aria-hidden />
          Connect
        </button>
      </nav>

      <main className={styles.main}>
        {tab === 'product' && <ProductTab />}
        {tab === 'workflow' && <WorkflowTab />}
        {tab === 'credentials' && <CredentialsTab />}
      </main>
    </div>
  );
}
