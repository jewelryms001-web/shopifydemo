'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import styles from './portal.module.css';

type Mode = 'login' | 'register';

function safeReturnPath(raw: string | null) {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/product';
  if (raw === '/') return '/product';
  return raw;
}

function QaAuthFormInner({ mode }: { mode: Mode }) {
  const searchParams = useSearchParams();
  const returnTo = safeReturnPath(searchParams.get('next'));

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const path = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body =
        mode === 'login'
          ? { email, password }
          : { email, password, displayName };
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Request failed');
        return;
      }
      window.location.href = returnTo;
    } catch {
      setError('Network error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={styles.authPanel}>
      <h1 className={styles.authTitle}>{mode === 'login' ? 'QA sign in' : 'QA registration'}</h1>
      <p className={styles.authSubtitle}>
        Runs are tied to your account for history and analytics.
      </p>
      <form className={styles.authForm} onSubmit={submit}>
        {mode === 'register' && (
          <label className={styles.authLabel}>
            Display name
            <input
              className={styles.authInput}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
              minLength={2}
              autoComplete="name"
            />
          </label>
        )}
        <label className={styles.authLabel}>
          Email
          <input
            className={styles.authInput}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
        </label>
        <label className={styles.authLabel}>
          Password
          <input
            className={styles.authInput}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={8}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          />
        </label>
        {error && <p className={styles.errorBanner}>{error}</p>}
        <button type="submit" className={styles.runBtn} disabled={loading}>
          {loading ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
        </button>
      </form>
      <p className={styles.authSwitch}>
        {mode === 'login' ? (
          <>
            New QA tester? <Link href="/register">Register</Link>
          </>
        ) : (
          <>
            Already registered? <Link href="/login">Sign in</Link>
          </>
        )}
      </p>
      <p className={styles.authSwitch}>
        <Link href={returnTo}>← Back to portal</Link>
      </p>
    </div>
  );
}

export function QaAuthForm({ mode }: { mode: Mode }) {
  return (
    <Suspense fallback={<p className={styles.statusHintMuted}>Loading…</p>}>
      <QaAuthFormInner mode={mode} />
    </Suspense>
  );
}
