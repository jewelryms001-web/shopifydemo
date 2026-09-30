'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import styles from './portal.module.css';

type QaUser = {
  id: string;
  email: string;
  displayName: string;
};

type Props = {
  children: React.ReactNode;
  /** Shown when not signed in (e.g. "Run history"). */
  featureLabel: string;
  /** Optional return path after login, e.g. `/?tab=history`. */
  returnTo?: string;
};

export function QaSignInGate({ children, featureLabel, returnTo = '/product' }: Props) {
  const [user, setUser] = useState<QaUser | null>(null);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch('/api/auth/me');
    const data = await res.json();
    setUser(data.user || null);
    setLoaded(true);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!loaded) {
    return <p className={styles.statusHintMuted}>Checking sign-in…</p>;
  }

  if (!user) {
    const loginHref =
      returnTo && returnTo !== '/product' ? `/login?next=${encodeURIComponent(returnTo)}` : '/login';
    return (
      <div className={styles.modeBannerMuted}>
        <p style={{ margin: '0 0 0.75rem' }}>
          <strong>{featureLabel}</strong> requires a QA account — same sign-in as Product runs and Lookups.
        </p>
        <p style={{ margin: 0, display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <Link href={loginHref} className={styles.textToolBtn}>
            QA sign in
          </Link>
          <Link href="/register" className={styles.textToolBtn}>
            Register
          </Link>
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
