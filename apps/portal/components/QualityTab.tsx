'use client';

import { ClipboardCopy, Download, Play, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  failedRunsAnalysisJson,
  ISSUE_TYPE_LABEL,
  type FailedRunCluster,
  type FailedRunExportItem,
  type FailedRunsExport,
  type IssueTypeCode,
} from '@/lib/failed-runs-export';
import { portalTabHref } from '@/lib/portal-nav';
import { formatRunFinishedLocal } from '@/lib/run-progress-ui';
import styles from './portal.module.css';

type ExportMeta = {
  totalSnapshotsInDb: number;
  snapshotsFetched: number;
  fetchLimit: number;
  historyWindowCapped: boolean;
};

type ExportResponse = {
  configured: boolean;
  message?: string;
  export: FailedRunsExport | null;
  meta?: ExportMeta;
};

const ISSUE_FILTER_OPTIONS: IssueTypeCode[] = [
  'KMS_ROUTE',
  'KMS_CONFLICT',
  'COPY_FAIL',
  'ACCURACY_FAIL',
  'SCRAPE_VARIANT',
  'NEEDS_REVIEW',
  'OTHER',
];

const LIVE_REFRESH_MS = 45_000;

type ViewMode = 'newest' | 'groups' | 'rerun' | 'cleared';

function shortUrl(url: string) {
  try {
    const u = new URL(url);
    return `${u.hostname}${u.pathname.length > 40 ? `${u.pathname.slice(0, 40)}…` : u.pathname}`;
  } catch {
    return url.length > 48 ? `${url.slice(0, 48)}…` : url;
  }
}

export function QualityTab() {
  const [data, setData] = useState<FailedRunsExport | null>(null);
  const [configured, setConfigured] = useState(true);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [vendorFilter, setVendorFilter] = useState('all');
  const [issueFilter, setIssueFilter] = useState('all');
  const [copyNote, setCopyNote] = useState<string | null>(null);
  const [expandedCluster, setExpandedCluster] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('newest');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [meta, setMeta] = useState<ExportMeta | null>(null);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string | null>(null);
  const [liveRefresh, setLiveRefresh] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (opts?: { quiet?: boolean }) => {
    if (!opts?.quiet) setLoading(true);
    else setRefreshing(true);
    setMessage(null);
    try {
      const res = await fetch('/api/runs/failed-export?format=json');
      const body = (await res.json()) as ExportResponse & { error?: string };
      if (!res.ok) {
        setMessage(body.error || 'Failed to load quality export');
        if (!opts?.quiet) setData(null);
        return;
      }
      setConfigured(body.configured !== false);
      setMessage(body.message || null);
      if (body.export) {
        setData(body.export);
        setMeta(body.meta ?? null);
        setLastRefreshedAt(new Date().toISOString());
        if (!opts?.quiet) setSelected(new Set());
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!liveRefresh || !configured) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') load({ quiet: true });
    }, LIVE_REFRESH_MS);
    return () => window.clearInterval(id);
  }, [liveRefresh, configured, load]);

  const vendorOptions = useMemo(() => {
    if (!data?.items?.length) return [];
    const counts = new Map<string, number>();
    for (const row of data.items) {
      const v = String(row.vendor || '').trim();
      if (!v || v === '—') continue;
      counts.set(v, (counts.get(v) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [data]);

  const items = useMemo(() => {
    if (!data?.items) return [];
    return data.items
      .filter((row) => {
        if (vendorFilter !== 'all' && row.vendor !== vendorFilter) return false;
        if (issueFilter !== 'all' && row.issueType !== issueFilter) return false;
        return true;
      })
      .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
  }, [data, vendorFilter, issueFilter]);

  const clusters = useMemo(() => {
    if (!data?.clusters) return [];
    return data.clusters.filter((c) => {
      if (vendorFilter !== 'all' && c.vendor !== vendorFilter) return false;
      if (issueFilter !== 'all' && c.issueType !== issueFilter) return false;
      return true;
    });
  }, [data, vendorFilter, issueFilter]);

  const issueCounts = useMemo(() => {
    const counts = new Map<IssueTypeCode, number>();
    for (const row of data?.items ?? []) {
      counts.set(row.issueType, (counts.get(row.issueType) ?? 0) + 1);
    }
    return counts;
  }, [data]);

  const otherLatestCount = useMemo(() => {
    if (!data) return 0;
    return Math.max(0, data.uniqueUrls - data.currentFailureCount - data.resolvedPassCount);
  }, [data]);

  const filtersActive = vendorFilter !== 'all' || issueFilter !== 'all';

  const recentlyCleared = useMemo(() => {
    if (!data?.recentlyCleared?.length) return [];
    return data.recentlyCleared.filter((row) => {
      if (vendorFilter !== 'all' && row.vendor !== vendorFilter) return false;
      return true;
    });
  }, [data, vendorFilter]);

  async function copyText(text: string, label: string) {
    await navigator.clipboard.writeText(text);
    setCopyNote(label);
    setTimeout(() => setCopyNote(null), 2500);
  }

  function copyJsonRows(rows: FailedRunExportItem[], label: string) {
    return copyText(failedRunsAnalysisJson(rows), label);
  }

  function copyUrlList(urls: string[], label: string) {
    return copyText(urls.join('\n'), label);
  }

  async function copyFailedTsv() {
    const res = await fetch('/api/runs/failed-export?format=tsv');
    const text = await res.text();
    if (!res.ok) throw new Error(text || 'Copy failed');
    await copyText(text, 'Copied failed rows (TSV)');
  }

  async function copyClusterSummary() {
    const res = await fetch('/api/runs/failed-export?format=summary');
    const text = await res.text();
    if (!res.ok) throw new Error(text || 'Copy failed');
    await copyText(text, 'Copied cluster summary');
  }

  function download(format: 'csv' | 'json') {
    window.location.href = `/api/runs/failed-export?format=${format}`;
  }

  function clusterRows(cluster: FailedRunCluster): FailedRunExportItem[] {
    return items
      .filter((i) => i.clusterKey === cluster.clusterKey)
      .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
  }

  function toggleRow(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAllVisible() {
    if (selected.size === items.length) setSelected(new Set());
    else setSelected(new Set(items.map((i) => i.snapshotId)));
  }

  const selectedRows = items.filter((i) => selected.has(i.snapshotId));

  return (
    <div className={styles.historyLayout}>
      <div className={styles.historyToolbar}>
        <p className={styles.analysisIntro}>
          <strong>Quality</strong> — latest snapshot per URL. Fix KMS → <strong>Re-run queue</strong> →{' '}
          <strong>Cleared</strong> shows fail/pass times. Counts refresh{' '}
          {liveRefresh ? `every ${LIVE_REFRESH_MS / 1000}s` : 'when you click Refresh'}.
        </p>
        <div className={styles.historyToolbarActions}>
          <label className={styles.textToolBtn} style={{ cursor: 'pointer', gap: '0.35rem' }}>
            <input
              type="checkbox"
              checked={liveRefresh}
              onChange={(e) => setLiveRefresh(e.target.checked)}
              aria-label="Live refresh every 45 seconds"
            />
            Live
          </label>
          <button
            type="button"
            className={styles.textToolBtn}
            onClick={() => load()}
            disabled={loading || refreshing}
          >
            <RefreshCw size={16} aria-hidden className={refreshing ? styles.spinIcon : undefined} /> Refresh
          </button>
          <button
            type="button"
            className={styles.textToolBtn}
            onClick={() =>
              copyJsonRows(
                selectedRows.length ? selectedRows : items,
                selectedRows.length
                  ? `Copied JSON (${selectedRows.length} selected)`
                  : `Copied JSON (${items.length} failures)`,
              ).catch((e) => setCopyNote(e.message))
            }
            disabled={!items.length}
          >
            <ClipboardCopy size={16} aria-hidden /> Copy JSON
          </button>
          <button
            type="button"
            className={styles.textToolBtn}
            onClick={() => copyFailedTsv().catch((e) => setCopyNote(e.message))}
            disabled={!items.length}
          >
            <ClipboardCopy size={16} aria-hidden /> Copy TSV
          </button>
          <button
            type="button"
            className={styles.textToolBtn}
            onClick={() => copyClusterSummary().catch((e) => setCopyNote(e.message))}
            disabled={!clusters.length}
          >
            <ClipboardCopy size={16} aria-hidden /> Copy summary
          </button>
          <button
            type="button"
            className={styles.textToolBtn}
            onClick={() => download('csv')}
            disabled={!items.length}
          >
            <Download size={16} aria-hidden /> CSV
          </button>
          <button type="button" className={styles.textToolBtn} onClick={() => download('json')} disabled={!data}>
            <Download size={16} aria-hidden /> JSON file
          </button>
        </div>
      </div>

      {copyNote && <p className={styles.modeBannerMuted}>{copyNote}</p>}
      {message && <p className={styles.modeBannerMuted}>{message}</p>}

      {!configured && (
        <p className={styles.modeBannerMuted}>Postgres not configured — Quality needs DATABASE_URL on the server.</p>
      )}

      {loading && !data && <p className={styles.statusHintMuted}>Loading failures…</p>}

      {data && (
        <>
          <div className={styles.statGrid} style={{ marginTop: '0.75rem' }}>
            <div className={styles.statCard}>
              <span className={styles.statValue}>{data.currentFailureCount}</span>
              <span className={styles.statLabel}>Open (latest FAIL)</span>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statValue}>{data.resolvedPassCount}</span>
              <span className={styles.statLabel}>Cleared (latest PASS)</span>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statValue}>{data.uniqueUrls}</span>
              <span className={styles.statLabel}>URLs in window</span>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statValue}>
                {meta?.totalSnapshotsInDb ?? data.snapshotRowsScanned}
              </span>
              <span className={styles.statLabel}>Snapshots in DB</span>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statValue}>{data.snapshotRowsScanned}</span>
              <span className={styles.statLabel}>Snapshots loaded</span>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statValue}>{items.length}</span>
              <span className={styles.statLabel}>Rows showing</span>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statValue}>{clusters.length}</span>
              <span className={styles.statLabel}>Issue groups</span>
            </div>
            <div className={styles.statCard}>
              <span className={styles.statValue}>{recentlyCleared.length}</span>
              <span className={styles.statLabel}>Fail→pass cleared</span>
            </div>
            {otherLatestCount > 0 && (
              <div className={styles.statCard}>
                <span className={styles.statValue}>{otherLatestCount}</span>
                <span className={styles.statLabel}>Other latest QA</span>
              </div>
            )}
          </div>

          <p className={styles.modeBannerMuted} style={{ marginTop: '0.5rem' }}>
            {filtersActive ? (
              <>
                Showing <strong>{items.length}</strong> of <strong>{data.currentFailureCount}</strong> open failures
                {selected.size > 0 ? ` · ${selected.size} selected` : ''}
              </>
            ) : (
              <>
                Table lists <strong>{items.length}</strong> open failures ·{' '}
                <strong>{data.resolvedPassCount}</strong> URLs cleared by a recent PASS
                {recentlyCleared.length > 0 && (
                  <>
                    {' '}
                    · <strong>{recentlyCleared.length}</strong> with fail→pass in history
                  </>
                )}
              </>
            )}
            {lastRefreshedAt && (
              <> · Updated {formatRunFinishedLocal(lastRefreshedAt)}</>
            )}
            {refreshing && <> · Refreshing…</>}
            {meta?.historyWindowCapped && (
              <>
                {' '}
                · Only the newest <strong>{meta.fetchLimit}</strong> snapshots are loaded — raise cap in API if counts
                look off.
              </>
            )}
          </p>

          <div className={styles.historyToolbar} style={{ marginTop: '0.5rem', flexWrap: 'wrap' }}>
            <span className={styles.statusHintMuted} style={{ alignSelf: 'center', marginRight: '0.35rem' }}>
              Issue chips:
            </span>
            <div className={styles.historyToolbarActions} style={{ flexWrap: 'wrap' }}>
              <button
                type="button"
                className={issueFilter === 'all' ? styles.tabActive : styles.textToolBtn}
                onClick={() => setIssueFilter('all')}
              >
                All ({data.currentFailureCount})
              </button>
              {ISSUE_FILTER_OPTIONS.map((code) => {
                const n = issueCounts.get(code) ?? 0;
                if (!n) return null;
                return (
                  <button
                    key={code}
                    type="button"
                    className={issueFilter === code ? styles.tabActive : styles.textToolBtn}
                    onClick={() => setIssueFilter(code)}
                  >
                    {ISSUE_TYPE_LABEL[code]} ({n})
                  </button>
                );
              })}
            </div>
          </div>

          <div className={styles.analyticsFilters} style={{ marginTop: '0.75rem' }}>
            <label className={styles.analyticsFilterField}>
              Vendor
              <select
                className={styles.portalSelect}
                value={vendorFilter}
                onChange={(e) => setVendorFilter(e.target.value)}
                aria-label="Filter by vendor"
              >
                <option value="all">All vendors</option>
                {vendorOptions.map(([name, count]) => (
                  <option key={name} value={name}>
                    {name} ({count})
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.analyticsFilterField}>
              Issue type
              <select
                className={styles.portalSelect}
                value={issueFilter}
                onChange={(e) => setIssueFilter(e.target.value)}
                aria-label="Filter by issue type"
              >
                <option value="all">All issues ({data.currentFailureCount})</option>
                {ISSUE_FILTER_OPTIONS.map((code) => {
                  const n = issueCounts.get(code) ?? 0;
                  if (!n) return null;
                  return (
                    <option key={code} value={code}>
                      {ISSUE_TYPE_LABEL[code]} ({n})
                    </option>
                  );
                })}
              </select>
            </label>
          </div>
          <div className={styles.historyToolbar} style={{ marginTop: '0.65rem' }}>
            <div className={styles.historyToolbarActions}>
              <button
                type="button"
                className={viewMode === 'newest' ? styles.tabActive : styles.textToolBtn}
                onClick={() => setViewMode('newest')}
              >
                Newest first
              </button>
              <button
                type="button"
                className={viewMode === 'groups' ? styles.tabActive : styles.textToolBtn}
                onClick={() => setViewMode('groups')}
              >
                Issue groups
              </button>
              <button
                type="button"
                className={viewMode === 'rerun' ? styles.tabActive : styles.textToolBtn}
                onClick={() => setViewMode('rerun')}
              >
                Re-run queue ({items.length})
              </button>
              <button
                type="button"
                className={viewMode === 'cleared' ? styles.tabActive : styles.textToolBtn}
                onClick={() => setViewMode('cleared')}
              >
                Cleared ({recentlyCleared.length})
              </button>
            </div>
          </div>

          {viewMode === 'newest' && (
            <div className={styles.historyMain} style={{ marginTop: '1rem' }}>
              <h3 className={styles.historyNavTitle}>
                Newest failures ({items.length}
                {filtersActive ? ` filtered · ${data.currentFailureCount} total open` : ''})
              </h3>
              {items.length === 0 ? (
                <p className={styles.statusHintMuted}>No failures match filters.</p>
              ) : (
                <table className={styles.lookupTable} style={{ width: '100%', fontSize: '0.9rem' }}>
                  <thead>
                    <tr>
                      <th>
                        <input
                          type="checkbox"
                          checked={selected.size === items.length && items.length > 0}
                          onChange={toggleAllVisible}
                          aria-label="Select all visible rows"
                        />
                      </th>
                      <th>When</th>
                      <th>URL</th>
                      <th>Issue</th>
                      <th>QA</th>
                      <th>Prompt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((row) => (
                      <tr key={row.snapshotId}>
                        <td>
                          <input
                            type="checkbox"
                            checked={selected.has(row.snapshotId)}
                            onChange={() => toggleRow(row.snapshotId)}
                            aria-label={`Select ${shortUrl(row.productUrl)}`}
                          />
                        </td>
                        <td className={styles.statusHintMuted}>{formatRunFinishedLocal(row.finishedAt)}</td>
                        <td>
                          <Link href={portalTabHref('history', { url: row.productUrl })} title={row.productUrl}>
                            {shortUrl(row.productUrl)}
                          </Link>
                          <div className={styles.statusHintMuted}>{row.vendor}</div>
                        </td>
                        <td>{row.issueTypeLabel}</td>
                        <td>
                          {row.qaStatus}
                          {row.aiScore != null ? ` · ${row.aiScore}` : ''}
                        </td>
                        <td className={styles.statusHintMuted}>{row.promptId}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {viewMode === 'rerun' && (
            <div className={styles.historyMain} style={{ marginTop: '1rem' }}>
              <div className={styles.historyToolbar} style={{ marginBottom: '0.65rem' }}>
                <p className={styles.statusHintMuted} style={{ margin: 0, flex: 1 }}>
                  <strong>Run</strong> opens Product with a clean tab when no run is active (skips if engine busy).
                  <strong> Cleared</strong> updates on Refresh after the new snapshot is PASS.
                </p>
                <button
                  type="button"
                  className={styles.textToolBtn}
                  disabled={!items.length}
                  onClick={() =>
                    copyUrlList(
                      items.map((r) => r.productUrl),
                      `Copied ${items.length} URLs (one per line)`,
                    ).catch((e) => setCopyNote(e.message))
                  }
                >
                  <ClipboardCopy size={14} aria-hidden /> Copy all URLs
                </button>
                <button
                  type="button"
                  className={styles.textToolBtn}
                  disabled={!items.length}
                  onClick={() =>
                    copyJsonRows(items, `Copied JSON (${items.length} failures)`).catch((e) =>
                      setCopyNote(e.message),
                    )
                  }
                >
                  <ClipboardCopy size={14} aria-hidden /> Copy all JSON
                </button>
              </div>
              {items.length === 0 ? (
                <p className={styles.statusHintMuted}>No failures match filters.</p>
              ) : (
                <table className={styles.lookupTable} style={{ width: '100%', fontSize: '0.9rem' }}>
                  <thead>
                    <tr>
                      <th>Vendor</th>
                      <th>Failed at</th>
                      <th>Product URL</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((row) => (
                      <tr key={row.snapshotId}>
                        <td>{row.vendor}</td>
                        <td className={styles.statusHintMuted} title={`Snapshot ${row.snapshotId}`}>
                          {formatRunFinishedLocal(row.finishedAt)}
                        </td>
                        <td>
                          <span title={row.productUrl}>{shortUrl(row.productUrl)}</span>
                        </td>
                        <td>
                          <div className={styles.historyToolbarActions} style={{ flexWrap: 'nowrap' }}>
                            <button
                              type="button"
                              className={styles.textToolBtn}
                              onClick={() =>
                                copyText(row.productUrl, 'Copied URL').catch((e) => setCopyNote(e.message))
                              }
                            >
                              <ClipboardCopy size={14} aria-hidden /> Copy URL
                            </button>
                            <button
                              type="button"
                              className={styles.textToolBtn}
                              onClick={() =>
                                copyJsonRows([row], 'Copied row JSON').catch((e) => setCopyNote(e.message))
                              }
                            >
                              <ClipboardCopy size={14} aria-hidden /> Copy JSON
                            </button>
                            <Link
                              href={portalTabHref('product', { url: row.productUrl, rerun: '1' })}
                              className={styles.textToolBtn}
                              style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                            >
                              <Play size={14} aria-hidden /> Run
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {viewMode === 'cleared' && (
            <div className={styles.historyMain} style={{ marginTop: '1rem' }}>
              <p className={styles.statusHintMuted}>
                Postgres history: newest snapshot <strong>PASS</strong> with an older <strong>FAIL</strong> on the same
                URL (within loaded snapshots). Re-run after KMS fix moves a URL here, then off open failures.
              </p>
              {recentlyCleared.length === 0 ? (
                <p className={styles.statusHintMuted}>No fail→pass pairs in the current history window.</p>
              ) : (
                <table className={styles.lookupTable} style={{ width: '100%', fontSize: '0.9rem' }}>
                  <thead>
                    <tr>
                      <th>Vendor</th>
                      <th>Failed at</th>
                      <th>Passed at</th>
                      <th>QA</th>
                      <th>URL</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentlyCleared.map((row) => (
                      <tr key={row.passedSnapshotId}>
                        <td>{row.vendor}</td>
                        <td className={styles.statusHintMuted} title={row.failedSnapshotId}>
                          {formatRunFinishedLocal(row.failedAt)}
                        </td>
                        <td className={styles.statusHintMuted} title={row.passedSnapshotId}>
                          {formatRunFinishedLocal(row.passedAt)}
                        </td>
                        <td>
                          <span className={styles.statusHintMuted}>{row.failedQaStatus}</span>
                          {' → '}
                          {row.passedQaStatus}
                        </td>
                        <td>
                          <Link href={portalTabHref('history', { url: row.productUrl })} title={row.productUrl}>
                            {shortUrl(row.productUrl)}
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {viewMode === 'groups' && (
            <div className={styles.historyMain} style={{ marginTop: '1rem' }}>
              <h3 className={styles.historyNavTitle}>Issue groups (newest group first)</h3>
              {clusters.length === 0 ? (
                <p className={styles.statusHintMuted}>No failures match filters.</p>
              ) : (
                <ul className={styles.historyNavList}>
                  {clusters.map((c) => {
                    const rows = clusterRows(c);
                    return (
                      <li key={c.clusterKey} style={{ marginBottom: '0.75rem' }}>
                        <button
                          type="button"
                          className={styles.textToolBtn}
                          style={{ width: '100%', textAlign: 'left' }}
                          onClick={() =>
                            setExpandedCluster(expandedCluster === c.clusterKey ? null : c.clusterKey)
                          }
                        >
                          <strong>{c.issueTypeLabel}</strong> · {c.vendor} · {c.promptId} ({c.count}) — latest{' '}
                          {formatRunFinishedLocal(c.newestFinishedAt)}
                        </button>
                        {expandedCluster === c.clusterKey && (
                          <div className={styles.modeBannerMuted} style={{ marginTop: '0.35rem' }}>
                            <p style={{ margin: '0 0 0.5rem' }}>
                              Source: {c.exampleSourceTitle || '—'}
                              <br />
                              Generated: {c.exampleGeneratedTitle || '—'}
                            </p>
                            {c.exampleQaIssues && <p style={{ margin: '0 0 0.5rem' }}>QA: {c.exampleQaIssues}</p>}
                            <button
                              type="button"
                              className={styles.textToolBtn}
                              onClick={() =>
                                copyJsonRows(rows, `Copied JSON for group (${rows.length})`).catch((e) =>
                                  setCopyNote(e.message),
                                )
                              }
                            >
                              <ClipboardCopy size={14} aria-hidden /> Copy JSON for this group
                            </button>
                            <ul className={styles.historyNavList} style={{ marginTop: '0.5rem' }}>
                              {rows.map((row) => (
                                <li key={row.snapshotId}>
                                  {formatRunFinishedLocal(row.finishedAt)} —{' '}
                                  <Link href={portalTabHref('history', { url: row.productUrl })}>
                                    {shortUrl(row.productUrl)}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}