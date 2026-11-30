'use client';

import { BarChart3, ClipboardCheck, Clock, KeyRound, Layers, Package, SlidersHorizontal } from 'lucide-react';
import { QmerceMark } from './QmerceLogo';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { portalTabFromPath, portalTabHref, type PortalTab } from '@/lib/portal-nav';
import { AnalysisTab } from './AnalysisTab';
import { BatchTab } from './BatchTab';
import { CredentialsTab } from './CredentialsTab';
import { HistoryTab } from './HistoryTab';
import { QualityTab } from './QualityTab';
import { LookupsTab } from './LookupsTab';
import { ProductTab } from './ProductTab';
import { QaAuthBar } from './QaAuthBar';
import { QaSignInGate } from './QaSignInGate';
import { RunWatchBanner } from './RunWatchBanner';
import { ThemeSettings } from './ThemeSettings';
import styles from './portal.module.css';

export type { PortalTab };

type Props = {
  activeTab: PortalTab;
};

function historyReturnTo(urlParam: string | null) {
  return portalTabHref('history', urlParam ? { url: urlParam } : undefined);
}

function PortalShellInner({ activeTab }: Props) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tab = portalTabFromPath(pathname) ?? activeTab;
  const historyUrl = searchParams.get('url');

  const navLink = (id: PortalTab, label: ReactNode, icon: ReactNode) => (
    <Link
      href={portalTabHref(id)}
      className={tab === id ? styles.tabActive : styles.tab}
      aria-current={tab === id ? 'page' : undefined}
    >
      {icon}
      {label}
    </Link>
  );

  return (
    <div className={styles.shellWide}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <Link href={portalTabHref('product')} className={styles.brandLink}>
            <span className={styles.brandMark} aria-hidden>
              <QmerceMark size={24} />
            </span>
            <div>
              <h1 className={styles.title}>Qmerce</h1>
              <p className={styles.subtitle}>Competitor URL → draft listing on your store</p>
            </div>
          </Link>
        </div>
        <div className={styles.headerActions}>
          <ThemeSettings />
          <QaAuthBar />
        </div>
      </header>

      <div className={styles.tabsStickyWrap}>
        <nav className={styles.tabs} aria-label="Main">
          {navLink(
            'product',
            'Product',
            <Package size={18} aria-hidden />,
          )}
          {navLink(
            'batch',
            'Batch',
            <Layers size={18} aria-hidden />,
          )}
          {navLink(
            'lookups',
            'Lookups & KMS',
            <SlidersHorizontal size={18} aria-hidden />,
          )}
          {navLink(
            'credentials',
            'Connect',
            <KeyRound size={18} aria-hidden />,
          )}
          {navLink(
            'history',
            'History',
            <Clock size={18} aria-hidden />,
          )}
          {navLink(
            'analytics',
            'Analytics',
            <BarChart3 size={18} aria-hidden />,
          )}
          {navLink(
            'quality',
            'Quality',
            <ClipboardCheck size={18} aria-hidden />,
          )}
        </nav>
      </div>

      <RunWatchBanner />

      <main className={styles.main}>
        {tab === 'product' && (
          <Suspense fallback={<p className={styles.statusHintMuted}>Loading product…</p>}>
            <ProductTab />
          </Suspense>
        )}
        {tab === 'batch' && (
          <QaSignInGate featureLabel="Batch upload" returnTo={portalTabHref('batch')}>
            <BatchTab />
          </QaSignInGate>
        )}
        {tab === 'lookups' && <LookupsTab />}
        {tab === 'credentials' && <CredentialsTab />}
        {tab === 'history' && (
          <QaSignInGate featureLabel="Run history" returnTo={historyReturnTo(historyUrl)}>
            <Suspense fallback={<p className={styles.statusHintMuted}>Loading history…</p>}>
              <HistoryTab />
            </Suspense>
          </QaSignInGate>
        )}
        {tab === 'analytics' && (
          <QaSignInGate featureLabel="Run analytics" returnTo={portalTabHref('analytics')}>
            <AnalysisTab />
          </QaSignInGate>
        )}
        {tab === 'quality' && (
          <QaSignInGate featureLabel="Quality export" returnTo={portalTabHref('quality')}>
            <QualityTab />
          </QaSignInGate>
        )}
      </main>
    </div>
  );
}

export function PortalShell({ activeTab }: Props) {
  return (
    <Suspense fallback={<p className={styles.statusHintMuted}>Loading portal…</p>}>
      <PortalShellInner activeTab={activeTab} />
    </Suspense>
  );
}
