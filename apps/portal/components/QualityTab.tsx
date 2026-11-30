'use client';

import { ClipboardCopy, Download, Play, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  failedRunsAnalysisJson,
  type FailedRunCluster,
  type FailedRunExportItem,
  type FailedRunsExport,
} from '@/lib/failed-runs-export';
import { portalTabHref } from '@/lib/portal-nav';
import { formatRunFinishedLocal } from '@/lib/run-progress-ui';
import styles from './portal.module.css';

type ExportResponse = {
  configured: boolean;
  message?: string;
  export: FailedRunsExport | null;
};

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

  const load = useCallback(async () => {
    setLoading(true);
    setMessage(null);
    const res = await fetch('/api/runs/failed-export?format=json');
    const body = (await res.json()) as ExportResponse & { error?: string };
    if (!res.ok) {
      setMessage(body.error || 'Failed to load quality export');
      setData(null);
      setLoading(false);
      return;
    }
    setConfigured(body.configured !== false);
    setMessage(body.message || null);
    setData(body.export);
    setSelected(new Set());
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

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
          <strong>Quality</strong> — latest failure per URL from Postgres. Fix KMS → use{' '}
          <strong>Re-run queue</strong> (copy URL → Product → Run) → cleared rows show fail/pass times.
        </p>
        <div className={styles.historyToolbarActions}>
          <button type="button" className={styles.textToolBtn} onClick={() => load()} disabled={loading}>
            <RefreshCw size={16} aria-hidden /> Refresh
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
          <div className={styles.modeBannerMuted}>
            Open failures: <strong>{items.length}</strong>
            {items.length !== data.currentFailureCount ? ` (of ${data.currentFailureCount} total)` : ''} · Resolved
            (latest PASS): {data.resolvedPassCount}
            {recentlyCleared.length > 0 && (
              <>
                {' '}
                · Fixed &amp; re-run (fail→pass): <strong>{recentlyCleared.length}</strong>
              </>
            )}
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
                <option value="all">All issues</option>
                <option value="KMS_ROUTE">Preload mismatch</option>
                <option value="KMS_CONFLICT">Conflicting setup</option>
                <option value="COPY_FAIL">Copy too similar</option>
                <option value="ACCURACY_FAIL">Content accuracy</option>
                <option value="SCRAPE_VARIANT">Variants / scrape</option>
                <option value="NEEDS_REVIEW">Needs review</option>
                <option value="OTHER">Other</option>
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
              <h3 className={styles.historyNavTitle}>Newest failures</h3>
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
                  One URL per row — failed timestamp is the latest open FAIL snapshot. After KMS fix, copy URL or
                  open Product to Run.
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
                            <Link
                              href={portalTabHref('product', { url: row.productUrl })}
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