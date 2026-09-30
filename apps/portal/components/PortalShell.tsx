'use client';

import { BarChart3, Clock, KeyRound, Package, SlidersHorizontal } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { AnalysisTab } from './AnalysisTab';
import { CredentialsTab } from './CredentialsTab';
import { HistoryTab } from './HistoryTab';
import { LookupsTab } from './LookupsTab';
import { ProductTab } from './ProductTab';
import { QaAuthBar } from './QaAuthBar';
import { QaSignInGate } from './QaSignInGate';
import styles from './portal.module.css';

export type PortalTab = 'product' | 'lookups' | 'credentials' | 'history' | 'analytics';

const PORTAL_TABS: PortalTab[] = ['product', 'lookups', 'credentials', 'history', 'analytics'];

function parsePortalTab(raw: string | null): PortalTab {
  if (raw && PORTAL_TABS.includes(raw as PortalTab)) return raw as PortalTab;
  return 'product';
}

function PortalShellInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab');
  const [tab, setTabState] = useState<PortalTab>(() => parsePortalTab(tabParam));

  useEffect(() => {
    setTabState(parsePortalTab(tabParam));
  }, [tabParam]);

  const setTab = useCallback(
    (next: PortalTab) => {
      setTabState(next);
      const q = new URLSearchParams(searchParams.toString());
      if (next === 'product') q.delete('tab');
      else q.set('tab', next);
      const qs = q.toString();
      router.replace(qs ? `/?${qs}` : '/', { scroll: false });
    },
    [router, searchParams],
  );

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
        <QaAuthBar />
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
          className={tab === 'lookups' ? styles.tabActive : styles.tab}
          onClick={() => setTab('lookups')}
        >
          <SlidersHorizontal size={16} aria-hidden />
          Lookups
        </button>
        <button
          type="button"
          className={tab === 'credentials' ? styles.tabActive : styles.tab}
          onClick={() => setTab('credentials')}
        >
          <KeyRound size={16} aria-hidden />
          Connect
        </button>
        <button
          type="button"
          className={tab === 'history' ? styles.tabActive : styles.tab}
          onClick={() => setTab('history')}
        >
          <Clock size={16} aria-hidden />
          History
        </button>
        <button
          type="button"
          className={tab === 'analytics' ? styles.tabActive : styles.tab}
          onClick={() => setTab('analytics')}
        >
          <BarChart3 size={16} aria-hidden />
          Analytics
        </button>
      </nav>

      <main className={styles.main}>
        {tab === 'product' && <ProductTab />}
        {tab === 'lookups' && <LookupsTab />}
        {tab === 'credentials' && <CredentialsTab />}
        {tab === 'history' && (
          <QaSignInGate featureLabel="Run history" returnTo={`/?tab=history${searchParams.get('url') ? `&url=${encodeURIComponent(searchParams.get('url')!)}` : ''}`}>
            <Suspense fallback={<p className={styles.statusHintMuted}>Loading history…</p>}>
              <HistoryTab />
            </Suspense>
          </QaSignInGate>
        )}
        {tab === 'analytics' && (
          <QaSignInGate featureLabel="Run analytics" returnTo="/?tab=analytics">
            <AnalysisTab />
          </QaSignInGate>
        )}
      </main>
    </div>
  );
}

export function PortalShell() {
  return (
    <Suspense fallback={<p className={styles.statusHintMuted}>Loading portal…</p>}>
      <PortalShellInner />
    </Suspense>
  );
}
