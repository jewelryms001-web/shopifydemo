import { CREDENTIALS } from '@/lib/workflow-stages';
import styles from './portal.module.css';

export function CredentialsTab() {
  return (
    <div>
      <div className={styles.banner}>
        <strong>v0 — read-only.</strong> Credentials still live in n8n today. After deal close,
        this tab becomes the encrypted vault (per-tenant Shopify, OpenAI, Browserless, etc.).
      </div>

      <div className={styles.card}>
        <h2>Integrations</h2>
        <p>Status reflects the current pilot: execution in n8n, control in Google Sheets.</p>
        <div className={styles.grid2}>
          {CREDENTIALS.map((c) => (
            <div key={c.id} className={styles.card}>
              <div className={styles.credHead}>
                <h3>{c.name}</h3>
                <span className={styles.status}>via n8n</span>
              </div>
              <p>{c.role}</p>
              <p className={styles.metaRow}>
                <span className={styles.metaLabel}>Today: </span>
                {c.pilot}
              </p>
              <p className={styles.metaRow}>
                <span className={styles.metaLabel}>SaaS: </span>
                {c.future}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className={styles.card} style={{ marginTop: '0.85rem' }}>
        <h2>Backend &amp; database (planned)</h2>
        <ul>
          <li>
            <strong style={{ color: 'var(--text)' }}>Postgres</strong> — organizations, users,
            products, run history, prompt versions
          </li>
          <li>
            <strong style={{ color: 'var(--text)' }}>Secrets</strong> — KMS / vault; no keys in git
            or browser
          </li>
          <li>
            <strong style={{ color: 'var(--text)' }}>AI layer</strong> — RAG on PromptLibrary +
            disclosure rules; QA eval sets per site tier
          </li>
        </ul>
      </div>
    </div>
  );
}
