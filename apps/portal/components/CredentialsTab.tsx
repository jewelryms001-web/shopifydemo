'use client';

import { useCallback, useEffect, useState } from 'react';
import { credentialIcon } from '@/lib/credential-icons';
import { AiViewsTestSection } from './AiViewsTestSection';
import { ModelFacesSection } from './ModelFacesSection';
import { QaSignInGate } from './QaSignInGate';
import styles from './portal.module.css';

type Cred = { id: string; label: string; connected: boolean };

export function CredentialsTab() {
  const [items, setItems] = useState<Cred[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const res = await fetch('/api/credentials');
    const data = await res.json();
    setItems(data.credentials ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function toggle(id: string, next: boolean) {
    setItems((prev) => prev.map((c) => (c.id === id ? { ...c, connected: next } : c)));
    await fetch('/api/credentials', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, connected: next }),
    });
  }

  const connectedCount = items.filter((c) => c.connected).length;

  return (
    <div className={styles.credLayout}>
      <p className={styles.credSummary}>
        <span className={styles.credSummaryNum}>{connectedCount}</span>
        <span className={styles.credSummaryLabel}>of {items.length || '—'} linked</span>
      </p>

      <ul className={styles.credGrid}>
        {loading ? (
          <li className={styles.credSkeleton} />
        ) : (
          items.map((c) => {
            const Icon = credentialIcon(c.id);
            return (
              <li key={c.id} className={styles.credTile}>
                <div className={styles.credTileLeft}>
                  <span
                    className={[
                      styles.credIconWrap,
                      c.connected ? styles.credIconOn : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    <Icon size={20} strokeWidth={2} aria-hidden />
                  </span>
                  <span className={styles.credName}>{c.label}</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={c.connected}
                  aria-label={`${c.label} ${c.connected ? 'connected' : 'disconnected'}`}
                  className={[styles.switch, c.connected ? styles.switchOn : ''].filter(Boolean).join(' ')}
                  onClick={() => toggle(c.id, !c.connected)}
                >
                  <span className={styles.switchThumb} />
                </button>
              </li>
            );
          })
        )}
      </ul>

      <p className={styles.lookupHelpText} style={{ marginTop: '1.25rem' }}>
        Scroll down for <strong>Model faces (AI views)</strong> — upload Men / Women / Kids / Unisex
        reference photos (requires QA sign-in + <code className={styles.lookupCode}>IMGBB_API_KEY</code>{' '}
        on Render).
      </p>

      <QaSignInGate featureLabel="AI provider tests" returnTo="/connect">
        <AiViewsTestSection />
      </QaSignInGate>

      <QaSignInGate featureLabel="Model face library" returnTo="/connect">
        <ModelFacesSection />
      </QaSignInGate>
    </div>
  );
}
