'use client';

import { useState } from 'react';
import { CredentialsTab } from './CredentialsTab';
import { WorkflowTab } from './WorkflowTab';
import styles from './portal.module.css';

type Tab = 'credentials' | 'workflow';

export function PortalShell() {
  const [tab, setTab] = useState<Tab>('workflow');

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <span className={styles.brandMark}>SPA</span>
          <div>
            <h1 className={styles.title}>ShopifyProductAdd Portal</h1>
            <p className={styles.subtitle}>Pilot shell · n8n engine · enterprise UX path</p>
          </div>
        </div>
        <div className={styles.headerRight}>
          <span className={styles.pill}>Pilot</span>
          <a
            className={styles.deckLink}
            href="https://github.com/Showrav88/shopifydemo/blob/main/presentation/workflow-ceo-presentation.html"
            target="_blank"
            rel="noreferrer"
          >
            CEO deck
          </a>
        </div>
      </header>

      <nav className={styles.tabs} aria-label="Main">
        <button
          type="button"
          className={tab === 'workflow' ? styles.tabActive : styles.tab}
          onClick={() => setTab('workflow')}
        >
          Workflow
        </button>
        <button
          type="button"
          className={tab === 'credentials' ? styles.tabActive : styles.tab}
          onClick={() => setTab('credentials')}
        >
          Credentials
        </button>
      </nav>

      <main className={styles.main}>
        {tab === 'workflow' ? <WorkflowTab /> : <CredentialsTab />}
      </main>

      <footer className={styles.footer}>
        <span>Front: Next.js on Vercel</span>
        <span>Runtime today: n8n + Sheets</span>
        <span>Future: API · Postgres · RAG on prompts</span>
      </footer>
    </div>
  );
}
