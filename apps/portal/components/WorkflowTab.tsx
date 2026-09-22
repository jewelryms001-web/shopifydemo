import { WORKFLOW_STAGES, WORKFLOW_VERSION } from '@/lib/workflow-stages';
import styles from './portal.module.css';

export function WorkflowTab() {
  return (
    <div>
      <div className={styles.banner}>
        <strong>{WORKFLOW_VERSION}</strong> — same pipeline as{' '}
        <code style={{ color: 'var(--accent)' }}>ShopifyProductAdd.V2.json</code>. This view will
        sync from n8n API (executions, version tag) in Phase 1.
      </div>

      <div className={styles.card}>
        <h2>End-to-end pipeline</h2>
        <div className={styles.pipeline}>
          <span className={styles.pipeStep}><strong>URL / GO</strong></span>
          <span className={styles.pipeArrow}>→</span>
          <span className={styles.pipeStep}>Scrape</span>
          <span className={styles.pipeArrow}>→</span>
          <span className={styles.pipeStep}>Vision + Image</span>
          <span className={styles.pipeArrow}>→</span>
          <span className={styles.pipeStep}>QA ≥ 90</span>
          <span className={styles.pipeArrow}>→</span>
          <span className={styles.pipeStep}><strong>Shopify draft</strong></span>
        </div>
        <p>
          Dual trigger: Google Sheets edit or Schedule batch with <code>Batch run = GO</code> (one
          row per tick).
        </p>
      </div>

      {WORKFLOW_STAGES.map((stage) => (
        <div key={stage.id} className={styles.stage}>
          <div className={styles.stageHead}>
            <span className={styles.stageTitle}>{stage.title}</span>
            <span className={styles.stageId}>{stage.id}</span>
          </div>
          <p>{stage.summary}</p>
          <div className={styles.nodeList}>
            {stage.nodes.map((n) => (
              <span key={n} className={styles.nodeChip}>{n}</span>
            ))}
          </div>
        </div>
      ))}

      <div className={styles.card} style={{ marginTop: '0.85rem' }}>
        <h2>What goes online (Vercel + private n8n)</h2>
        <ul>
          <li>
            <strong style={{ color: 'var(--text)' }}>Public:</strong> this portal, CEO deck,
            marketing
          </li>
          <li>
            <strong style={{ color: 'var(--text)' }}>Private:</strong> n8n editor &amp; webhooks
            (VPN / IP allowlist)
          </li>
          <li>
            <strong style={{ color: 'var(--text)' }}>Next:</strong> app webhook → trigger workflow →
            status in Workflow tab
          </li>
        </ul>
      </div>
    </div>
  );
}
