import Link from 'next/link';
import type { ReactNode } from 'react';
import styles from './portal.module.css';

type Props = {
  title: string;
  description: string;
  children: ReactNode;
};

/** Minimal layout for dev-only routes (not linked from main app nav). */
export function DevPageShell({ title, description, children }: Props) {
  return (
    <div className={styles.shellWide}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <div>
            <h1 className={styles.title}>{title}</h1>
            <p className={styles.subtitle}>{description}</p>
          </div>
        </div>
        <Link href="/product" className={styles.devBackLink}>
          ← Product portal
        </Link>
      </header>
      <main className={styles.main}>{children}</main>
    </div>
  );
}
