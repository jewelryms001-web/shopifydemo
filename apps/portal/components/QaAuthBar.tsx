'use client';

import Link from 'next/link';
import { LogOut, UserCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import styles from './portal.module.css';

type QaUser = {
  id: string;
  email: string;
  displayName: string;
};

export function QaAuthBar() {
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

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    window.location.reload();
  }

  if (!loaded) return null;

  return (
    <div className={styles.qaAuthBar}>
      {user ? (
        <>
          <span className={styles.qaAuthUser}>
            <UserCircle size={16} aria-hidden />
            {user.displayName}
          </span>
          <button type="button" className={styles.textToolBtn} onClick={logout}>
            <LogOut size={14} aria-hidden />
            Sign out
          </button>
        </>
      ) : (
        <>
          <Link href="/login" className={styles.textToolBtn}>
            QA sign in
          </Link>
          <Link href="/register" className={styles.textToolBtn}>
            Register
          </Link>
        </>
      )}
    </div>
  );
}
