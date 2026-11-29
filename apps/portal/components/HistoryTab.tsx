'use client';

import { ExternalLink, Eye, RefreshCw } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ProductRecord } from '@/lib/product-types';
import type { RunHistoryRow } from '@/lib/run-history';
import { formatRunFinishedLocal } from '@/lib/run-progress-ui';
import { HistoryRunDuration } from './HistoryRunDuration';
import { ProductSnapshotFields } from './ProductSnapshotFields';
import { ShopifyPreviewCard } from './ShopifyPreviewCard';
import styles from './portal.module.css';

type HistoryListItem = Omit<RunHistoryRow, 'payload'> & { hasPayload?: boolean };

type HistoryDiagnostics = {
  snapshotCount: number;
  jobsWithoutSnapshot: number;
  jobCounts: {
    total: number;
    complete: number;
    failed: number;
    running: number;
    queued: number;
  };
};

function shortUrl(url: string) {
  try {
    const u = new URL(url);
    const path = u.pathname.length > 36 ? `${u.pathname.slice(0, 36)}…` : u.pathname;
    return `${u.hostname}${path}`;
  } catch {
    return url.length > 48 ? `${url.slice(0, 48)}…` : url;
  }
}

function sameUrl(a: string, b: string) {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function HistoryTab() {
  const searchParams = useSearchParams();
  const urlParam = searchParams.get('url') || '';

  const [runs, setRuns] = useState<HistoryListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [urlSearch, setUrlSearch] = useState('');
  const [batchFilter, setBatchFilter] = useState<string>('');
  const [selectedUrl, setSelectedUrl] = useState<string | null>(urlParam.trim() || null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ProductRecord | null>(null);
  const [detailMeta, setDetailMeta] = useState<HistoryListItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [diagnostics, setDiagnostics] = useState<HistoryDiagnostics | null>(null);
  const [backfillBusy, setBackfillBusy] = useState(false);
  const [backfillNote, setBackfillNote] = useState<string | null>(null);

  useEffect(() => {
    if (urlParam.trim()) setSelectedUrl(urlParam.trim());
  }, [urlParam]);

  const load = useCallback(async () => {
    setLoading(true);
    setMessage(null);
    const res = await fetch('/api/runs/history?limit=150');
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
    setDiagnostics(data.diagnostics || null);
    setLoading(false);
  }, []);

  async function syncHistoryFromSheet() {
    setBackfillBusy(true);
    setBackfillNote(null);
    try {
      const res = await fetch('/api/runs/backfill-history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ limit: 30 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Sync failed');
      setBackfillNote(
        `Synced ${data.backfilled} run(s) from sheet (${data.skipped} skipped, ${data.scanned} scanned).`,
      );
      await load();
    } catch (e) {
      setBackfillNote(e instanceof Error ? e.message : 'Sync failed');
    } finally {
      setBackfillBusy(false);
    }
  }

  useEffect(() => {
    load();
  }, [load]);

  const batchOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of runs) {
      if (r.batchId && r.batchName) map.set(r.batchId, r.batchName);
    }
    return [...map.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [runs]);

  const runsInView = useMemo(() => {
    if (!batchFilter) return runs;
    return runs.filter((r) => r.batchId === batchFilter);
  }, [runs, batchFilter]);

  const urlNav = useMemo(() => {
    const map = new Map<string, { url: string; count: number; lastAt: string; vendor: string }>();
    for (const r of runsInView) {
      const key = r.productUrl.trim().toLowerCase();
      if (!key) continue;
      const prev = map.get(key);
      if (!prev) {
        map.set(key, {
          url: r.productUrl,
          count: 1,
          lastAt: r.createdAt,
          vendor: r.vendor,
        });
      } else {
        prev.count += 1;
        if (r.createdAt > prev.lastAt) prev.lastAt = r.createdAt;
      }
    }
    return [...map.values()].sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  }, [runsInView]);

  const filteredUrlNav = useMemo(() => {
    const q = urlSearch.trim().toLowerCase();
    if (!q) return urlNav;
    return urlNav.filter(
      (item) =>
        item.url.toLowerCase().includes(q) ||
        item.vendor.toLowerCase().includes(q) ||
        shortUrl(item.url).toLowerCase().includes(q),
    );
  }, [urlNav, urlSearch]);

  const runsForSelectedUrl = useMemo(() => {
    if (!selectedUrl) return [];
    return runsInView
      .filter((r) => sameUrl(r.productUrl, selectedUrl))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [runsInView, selectedUrl]);

  async function viewRun(run: HistoryListItem) {
    setSelectedId(run.snapshotId);
    setDetailLoading(true);
    setDetail(null);
    setDetailMeta(run);
    try {
      const res = await fetch(`/api/runs/history/${run.snapshotId}`);
      const data = await res.json();
      if (res.ok && data.run?.payload) {
        setDetail(data.run.payload as ProductRecord);
      }
    } finally {
      setDetailLoading(false);
    }
  }

  function runLooksFailed(jobStatus: string | null, qa: string) {
    const qaU = qa.toUpperCase();
    return qaU.startsWith('FAIL') || jobStatus === 'failed';
  }

  function statusPill(status: string | null, qa: string) {
    const qaU = qa.toUpperCase();
    if (qaU.startsWith('FAIL')) return styles.historyPillFail;
    if (qaU === 'PASS') return styles.historyPillPass;
    if (status === 'failed') return styles.historyPillFail;
    if (status === 'complete') return styles.historyPillPass;
    return styles.historyPillMuted;
  }

  function pickUrl(url: string) {
    setSelectedUrl(url);
    setSelectedId(null);
    setDetail(null);
    setDetailMeta(null);
  }

  return (
    <div className={styles.historyLayout}>
      <div className={styles.historyToolbar}>
        <p className={styles.analysisIntro}>
          Pick a product URL on the left, then use <strong>View</strong> on a run to open snapshot data.
        </p>
        <div className={styles.historyToolbarActions}>
          {batchOptions.length > 0 && (
            <label className={styles.batchAudienceSelect}>
              <span className={styles.statusHintMuted}>Batch</span>
              <select
                value={batchFilter}
                onChange={(e) => setBatchFilter(e.target.value)}
                aria-label="Filter by batch"
              >
                <option value="">All batches</option>
                {batchOptions.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button type="button" className={styles.textToolBtn} onClick={load} disabled={loading}>
            <RefreshCw size={14} className={loading ? styles.spinIcon : ''} aria-hidden />
            Refresh
          </button>
        </div>
      </div>

      {!configured && (
        <p className={styles.modeBannerMuted}>
          {message ||
            'Postgres not configured. Set DATABASE_URL on Render — snapshots are saved when a Run finishes.'}
        </p>
      )}

      {loading && runs.length === 0 && <p className={styles.statusHintMuted}>Loading run history…</p>}

      {!loading && configured && runs.length === 0 && (
        <div className={styles.modeBannerMuted}>
          <p style={{ margin: '0 0 0.5rem' }}>
            No snapshots in Postgres yet — History only shows runs saved when a job <strong>finishes</strong>{' '}
            (not live sheet data).
          </p>
          {diagnostics && diagnostics.jobCounts.total > 0 && (
            <p style={{ margin: '0 0 0.5rem', fontSize: '0.78rem' }}>
              Jobs in DB: {diagnostics.jobCounts.total} total · {diagnostics.jobCounts.complete} complete ·{' '}
              {diagnostics.jobCounts.running} running · {diagnostics.snapshotCount} snapshot
              {diagnostics.snapshotCount === 1 ? '' : 's'}.
            </p>
          )}
          {diagnostics && diagnostics.jobsWithoutSnapshot > 0 ? (
            <>
              <p style={{ margin: '0 0 0.65rem', fontSize: '0.78rem' }}>
                {diagnostics.jobsWithoutSnapshot} job(s) have no History row — common after Stop waiting, a 502 on
                the last poll, or runs before async finalize shipped. If the sheet already shows QA PASS + Shopify
                URL, sync from sheet:
              </p>
              <button
                type="button"
                className={styles.textToolBtn}
                disabled={backfillBusy}
                onClick={() => void syncHistoryFromSheet()}
              >
                <RefreshCw size={14} className={backfillBusy ? styles.spinIcon : ''} aria-hidden />
                Sync History from Google Sheet
              </button>
            </>
          ) : (
            <p style={{ margin: 0, fontSize: '0.78rem' }}>
              Finish a Run on the <strong>Product</strong> tab (portal Run → wait for complete), or open Product →{' '}
              <strong>Refresh sheet</strong> after the run finishes, then try Sync above.
            </p>
          )}
          {backfillNote && <p style={{ margin: '0.65rem 0 0', fontSize: '0.78rem' }}>{backfillNote}</p>}
        </div>
      )}

      {runs.length > 0 && (
        <div className={styles.historyBrowser}>
          <aside className={styles.historyNav} aria-label="Product URLs">
            <div className={styles.historyNavSearchWrap}>
              <input
                className={styles.historyNavSearch}
                type="search"
                placeholder="Search URLs…"
                value={urlSearch}
                onChange={(e) => setUrlSearch(e.target.value)}
                aria-label="Search product URLs"
              />
            </div>
            <p className={styles.historyNavTitle}>
              URLs ({filteredUrlNav.length}
              {urlSearch.trim() ? ` of ${urlNav.length}` : ''})
            </p>
            <ul className={styles.historyNavList}>
              {filteredUrlNav.length === 0 && (
                <li className={styles.historyNavEmpty}>No URLs match your search.</li>
              )}
              {filteredUrlNav.map((item) => {
                const active = selectedUrl ? sameUrl(selectedUrl, item.url) : false;
                return (
                  <li key={item.url}>
                    <button
                      type="button"
                      className={[styles.historyNavItem, active ? styles.historyNavItemActive : '']
                        .filter(Boolean)
                        .join(' ')}
                      onClick={() => pickUrl(item.url)}
                    >
                      <span className={styles.historyNavVendor}>{item.vendor}</span>
                      <span className={styles.historyNavUrl}>{shortUrl(item.url)}</span>
                      <span className={styles.historyNavMeta}>
                        {item.count} run{item.count === 1 ? '' : 's'}
                      </span>
                    </button>
                    <a
                      className={styles.historyNavOpen}
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      title="Open competitor site"
                    >
                      <ExternalLink size={12} aria-hidden />
                    </a>
                  </li>
                );
              })}
            </ul>
          </aside>

          <div className={styles.historyMain}>
            {!selectedUrl && (
              <p className={styles.modeBannerMuted}>Select a URL on the left to see its runs.</p>
            )}

            {selectedUrl && (
              <>
                <div className={styles.historySelectedUrlBar}>
                  <span className={styles.historySelectedUrlLabel}>Selected URL</span>
                  <span className={styles.historyMono} title={selectedUrl}>
                    {shortUrl(selectedUrl)}
                  </span>
                  <a
                    className={styles.textToolBtn}
                    href={selectedUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLink size={14} aria-hidden />
                    Open site
                  </a>
                </div>

                <div className={styles.historyTableWrap}>
                  <table className={styles.historyTable}>
                    <thead>
                      <tr>
                        <th>Finished</th>
                        <th>Run time</th>
                        <th>Batch</th>
                        <th>QA tester</th>
                        <th>Title</th>
                        <th>QA</th>
                        <th>Score</th>
                        <th aria-label="Actions" />
                      </tr>
                    </thead>
                    <tbody>
                      {runsForSelectedUrl.length === 0 && (
                        <tr>
                          <td colSpan={8} className={styles.historyEmptyCell}>
                            No runs for this URL in the latest batch.
                          </td>
                        </tr>
                      )}
                      {runsForSelectedUrl.map((run) => {
                        const viewing = selectedId === run.snapshotId;
                        return (
                          <tr key={run.snapshotId} className={viewing ? styles.historyRowSelected : undefined}>
                            <td className={styles.historyTime}>
                              {formatRunFinishedLocal(run.finishedAt || run.createdAt)}
                            </td>
                            <td>
                              {run.durationMs != null ? (
                                <HistoryRunDuration
                                  durationMs={run.durationMs}
                                  finishedAt={run.finishedAt}
                                  qaFail={runLooksFailed(run.jobStatus, run.qaStatus)}
                                />
                              ) : (
                                <span className={styles.historyDurationUnknown}>—</span>
                              )}
                            </td>
                            <td className={styles.statusHintMuted} title={run.batchName || undefined}>
                              {run.batchName || '—'}
                            </td>
                            <td>{run.qaTesterName || '—'}</td>
                            <td>
                              {run.title.slice(0, 48)}
                              {run.batchName && (
                                <span className={styles.batchPeekMeta}>Batch · {run.batchName}</span>
                              )}
                            </td>
                            <td>
                              <span
                                className={`${styles.historyPill} ${statusPill(run.jobStatus, run.qaStatus)}`}
                              >
                                {run.qaStatus}
                              </span>
                            </td>
                            <td>{run.aiScore ?? '—'}</td>
                            <td>
                              <button
                                type="button"
                                className={styles.historyViewBtn}
                                onClick={() => viewRun(run)}
                              >
                                <Eye size={14} aria-hidden />
                                View
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            <div className={styles.historyDetailPane}>
              {!selectedId && selectedUrl && (
                <p className={styles.modeBannerMuted}>Click View on a run to see snapshot fields.</p>
              )}
              {detailLoading && <p className={styles.statusHintMuted}>Loading snapshot…</p>}
              {detailMeta && detail && !detailLoading && (
                <>
                  <div className={styles.historyDetailHead}>
                    <div>
                      <p className={styles.historyDetailTitle}>{detail.title || 'Untitled'}</p>
                      {detailMeta.durationMs != null && (
                        <HistoryRunDuration
                          variant="detail"
                          durationMs={detailMeta.durationMs}
                          finishedAt={detailMeta.finishedAt}
                          qaFail={runLooksFailed(detailMeta.jobStatus, detailMeta.qaStatus)}
                        />
                      )}
                      <p className={styles.historyMono}>
                        Job {detailMeta.jobId} · {detailMeta.jobStatus}
                        {detailMeta.qaTesterName ? ` · ${detailMeta.qaTesterName}` : ''}
                        {detailMeta.batchName ? ` · Batch ${detailMeta.batchName}` : ''}
                        {detailMeta.durationMs == null
                          ? ` · ${formatRunFinishedLocal(detailMeta.finishedAt || detailMeta.createdAt)}`
                          : ''}
                      </p>
                    </div>
                    <a
                      className={styles.textToolBtn}
                      href={detail.productUrl || detailMeta.productUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <ExternalLink size={14} aria-hidden />
                      Open competitor
                    </a>
                  </div>
                  <div className={styles.historyDetailSplit}>
                    <ShopifyPreviewCard product={detail} live />
                    <ProductSnapshotFields product={detail} />
                  </div>
                  {detailMeta.errorMessage && (
                    <p className={styles.errorBanner}>{detailMeta.errorMessage}</p>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
