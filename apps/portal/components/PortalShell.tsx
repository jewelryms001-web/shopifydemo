'use client';

import { BarChart3, History, KeyRound, Package } from 'lucide-react';
import { useState } from 'react';
import { AnalysisTab } from './AnalysisTab';
import { CredentialsTab } from './CredentialsTab';
import { HistoryTab } from './HistoryTab';
import { ProductTab } from './ProductTab';
import styles from './portal.module.css';

type Tab = 'product' | 'history' | 'analysis' | 'credentials';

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
          className={tab === 'history' ? styles.tabActive : styles.tab}
          onClick={() => setTab('history')}
        >
          <History size={16} aria-hidden />
          History
        </button>
        <button
          type="button"
          className={tab === 'analysis' ? styles.tabActive : styles.tab}
          onClick={() => setTab('analysis')}
        >
          <BarChart3 size={16} aria-hidden />
          Analysis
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
        {tab === 'history' && <HistoryTab />}
        {tab === 'analysis' && <AnalysisTab />}
        {tab === 'credentials' && <CredentialsTab />}
      </main>
    </div>
  );
}
