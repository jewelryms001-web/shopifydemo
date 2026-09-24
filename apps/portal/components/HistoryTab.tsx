'use client';

import { ChevronDown, ChevronRight, RefreshCw } from 'lucide-react';
import { Fragment, useCallback, useEffect, useState } from 'react';
import type { ProductRecord } from '@/lib/product-types';
import type { RunHistoryRow } from '@/lib/run-history';
import styles from './portal.module.css';

type HistoryListItem = Omit<RunHistoryRow, 'payload'> & { hasPayload?: boolean };

export function HistoryTab() {
  const [runs, setRuns] = useState<HistoryListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [urlFilter, setUrlFilter] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ProductRecord | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setMessage(null);
    const q = urlFilter.trim()
      ? `?limit=80&url=${encodeURIComponent(urlFilter.trim())}`
      : '?limit=80';
    const res = await fetch(`/api/runs/history${q}`);
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error || 'Failed to load history');
      setRuns([]);
      setLoading(false);
      return;
    }
    setConfigured(data.configured !== false);
    setMessage(data.message || null);
    setRuns(data.runs || []);
    setLoading(false);
  }, [urlFilter]);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleExpand(snapshotId: string) {
    if (expandedId === snapshotId) {
      setExpandedId(null);
      setDetail(null);
      return;
    }
    setExpandedId(snapshotId);
    setDetailLoading(true);
    setDetail(null);
    try {
      const res = await fetch(`/api/runs/history/${snapshotId}`);
      const data = await res.json();
      if (res.ok && data.run?.payload) {
        setDetail(data.run.payload as ProductRecord);
      }
    } finally {
      setDetailLoading(false);
    }
  }

  function statusPill(status: string | null, qa: string) {
    const qaU = qa.toUpperCase();
    if (qaU.startsWith('FAIL')) return styles.historyPillFail;
    if (qaU === 'PASS') return styles.historyPillPass;
    if (status === 'failed') return styles.historyPillFail;
    if (status === 'complete') return styles.historyPillPass;
    return styles.historyPillMuted;
  }

  return (
    <div className={styles.historyLayout}>
      <div className={styles.historyToolbar}>
        <input
          className={styles.historyFilter}
          type="search"
          placeholder="Filter by URL fragment…"
          value={urlFilter}
          onChange={(e) => setUrlFilter(e.target.value)}
        />
        <button type="button" className={styles.textToolBtn} onClick={load} disabled={loading}>
          <RefreshCw size={14} className={loading ? styles.spinIcon : ''} aria-hidden />
          Refresh
        </button>
      </div>

      {!configured && (
        <p className={styles.modeBannerMuted}>
          {message ||
            'Postgres not configured. Set DATABASE_URL on Render — snapshots are saved when a Run finishes (complete or QA fail).'}
        </p>
      )}

      {configured && message && <p className={styles.modeBannerMuted}>{message}</p>}

      {loading && runs.length === 0 && <p className={styles.statusHintMuted}>Loading run history…</p>}

      {!loading && configured && runs.length === 0 && (
        <p className={styles.modeBannerMuted}>
          No snapshots yet. Finish a Run on the Product tab (success or QA fail). Runs
          before the history feature was deployed are not backfilled.
        </p>
      )}

      {runs.length > 0 && (
        <div className={styles.historyTableWrap}>
          <table className={styles.historyTable}>
            <thead>
              <tr>
                <th aria-label="Expand" />
                <th>When</th>
                <th>Title</th>
                <th>Vendor</th>
                <th>QA</th>
                <th>Score</th>
                <th>Job</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((run) => {
                const open = expandedId === run.snapshotId;
                return (
                  <Fragment key={run.snapshotId}>
                    <tr>
                      <td>
                        <button
                          type="button"
                          className={styles.historyExpandBtn}
                          onClick={() => toggleExpand(run.snapshotId)}
                          aria-expanded={open}
                        >
                          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        </button>
                      </td>
                      <td className={styles.historyTime}>
                        {new Date(run.createdAt).toLocaleString()}
                      </td>
                      <td>{run.title.slice(0, 48)}</td>
                      <td>{run.vendor}</td>
                      <td>
                        <span className={`${styles.historyPill} ${statusPill(run.jobStatus, run.qaStatus)}`}>
                          {run.qaStatus}
                        </span>
                      </td>
                      <td>{run.aiScore ?? '—'}</td>
                      <td className={styles.historyMono}>{run.jobStatus || '—'}</td>
                    </tr>
                    {open && (
                      <tr className={styles.historyDetailRow}>
                        <td colSpan={7}>
                          {detailLoading && <p className={styles.statusHintMuted}>Loading snapshot…</p>}
                          {!detailLoading && detail && (
                            <dl className={styles.historyDetailDl}>
                              <div>
                                <dt>Product URL</dt>
                                <dd className={styles.historyMono}>{run.productUrl}</dd>
                              </div>
                              <div>
                                <dt>Job ID</dt>
                                <dd className={styles.historyMono}>{run.jobId}</dd>
                              </div>
                              <div>
                                <dt>Prompt</dt>
                                <dd>{run.promptId}</dd>
                              </div>
                              <div>
                                <dt>Category</dt>
                                <dd>{run.productCategory}</dd>
                              </div>
                              <div>
                                <dt>Overlap %</dt>
                                <dd>{run.overlapPercent ?? '—'}</dd>
                              </div>
                              <div>
                                <dt>Shopify URL</dt>
                                <dd>
                                  {run.shopifyProductUrl ? (
                                    <a href={run.shopifyProductUrl} target="_blank" rel="noreferrer">
                                      {run.shopifyProductUrl.slice(0, 64)}…
                                    </a>
                                  ) : (
                                    '—'
                                  )}
                                </dd>
                              </div>
                              {run.errorMessage && (
                                <div className={styles.historyDetailWide}>
                                  <dt>Portal message</dt>
                                  <dd>{run.errorMessage}</dd>
                                </div>
                              )}
                              {detail.qaIssues && (
                                <div className={styles.historyDetailWide}>
                                  <dt>QA issues</dt>
                                  <dd>{detail.qaIssues}</dd>
                                </div>
                              )}
                            </dl>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
