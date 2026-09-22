'use client';

import { KeyRound, Workflow } from 'lucide-react';
import { useState } from 'react';
import { CredentialsTab } from './CredentialsTab';
import { WorkflowTab } from './WorkflowTab';
import styles from './portal.module.css';

type Tab = 'workflow' | 'credentials';

export function PortalShell() {
  const [tab, setTab] = useState<Tab>('workflow');

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <span className={styles.brandMark} aria-hidden>
            <Workflow size={18} strokeWidth={2.4} />
          </span>
          <div>
            <h1 className={styles.title}>Product Add</h1>
            <p className={styles.subtitle}>Sheet → scrape → Shopify draft</p>
          </div>
        </div>
      </header>

      <nav className={styles.tabs} aria-label="Main">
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
        {tab === 'workflow' ? <WorkflowTab /> : <CredentialsTab />}
      </main>
    </div>
  );
}
