'use client';

import { ClipboardCopy, Download, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FailedRunCluster, FailedRunExportItem, FailedRunsExport } from '@/lib/failed-runs-export';
import { portalTabHref } from '@/lib/portal-nav';
import { formatRunFinishedLocal } from '@/lib/run-progress-ui';
import styles from './portal.module.css';

type ExportResponse = {
  configured: boolean;
  message?: string;
  export: FailedRunsExport | null;
};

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
  const [vendorFilter, setVendorFilter] = useState('');
  const [issueFilter, setIssueFilter] = useState('');
  const [copyNote, setCopyNote] = useState<string | null>(null);
  const [expandedCluster, setExpandedCluster] = useState<string | null>(null);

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
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const items = useMemo(() => {
    if (!data?.items) return [];
    return data.items.filter((row) => {
      if (vendorFilter && !row.vendor.toLowerCase().includes(vendorFilter.toLowerCase())) return false;
      if (issueFilter && row.issueType !== issueFilter) return false;
      return true;
    });
  }, [data, vendorFilter, issueFilter]);

  const clusters = useMemo(() => {
    if (!data?.clusters) return [];
    return data.clusters.filter((c) => {
      if (vendorFilter && !c.vendor.toLowerCase().includes(vendorFilter.toLowerCase())) return false;
      if (issueFilter && c.issueType !== issueFilter) return false;
      return true;
    });
  }, [data, vendorFilter, issueFilter]);

  async function copyText(text: string, label: string) {
    await navigator.clipboard.writeText(text);
    setCopyNote(label);
    setTimeout(() => setCopyNote(null), 2500);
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
    return items.filter((i) => i.clusterKey === cluster.clusterKey);
  }

  return (
    <div className={styles.historyLayout}>
      <div className={styles.historyToolbar}>
        <p className={styles.analysisIntro}>
          <strong>Quality</strong> — current failures from Postgres History (latest run per product URL). Resolved
          URLs with a PASS snapshot are excluded automatically.
        </p>
        <div className={styles.historyToolbarActions}>
          <button type="button" className={styles.textToolBtn} onClick={() => load()} disabled={loading}>
            <RefreshCw size={16} aria-hidden /> Refresh
          </button>
          <button
            type="button"
            className={styles.textToolBtn}
            onClick={() => copyFailedTsv().catch((e) => setCopyNote(e.message))}
            disabled={!data?.currentFailureCount}
          >
            <ClipboardCopy size={16} aria-hidden /> Copy rows
          </button>
          <button
            type="button"
            className={styles.textToolBtn}
            onClick={() => copyClusterSummary().catch((e) => setCopyNote(e.message))}
            disabled={!data?.clusters.length}
          >
            <ClipboardCopy size={16} aria-hidden /> Copy summary
          </button>
          <button
            type="button"
            className={styles.textToolBtn}
            onClick={() => download('csv')}
            disabled={!data?.currentFailureCount}
          >
            <Download size={16} aria-hidden /> CSV
          </button>
          <button type="button" className={styles.textToolBtn} onClick={() => download('json')} disabled={!data}>
            <Download size={16} aria-hidden /> JSON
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
            Current failures: <strong>{data.currentFailureCount}</strong> · URLs tracked: {data.uniqueUrls} ·
            Latest PASS (resolved): {data.resolvedPassCount} · Clusters: {data.clusters.length}
          </div>

          <div className={styles.historyToolbar} style={{ marginTop: '0.75rem' }}>
            <label className={styles.batchAudienceSelect}>
              <span className={styles.statusHintMuted}>Vendor contains</span>
              <input
                className={styles.historyNavSearch}
                value={vendorFilter}
                onChange={(e) => setVendorFilter(e.target.value)}
                placeholder="Everlane"
              />
            </label>
            <label className={styles.batchAudienceSelect}>
              <span className={styles.statusHintMuted}>Issue type</span>
              <select
                className={styles.batchAudienceSelect}
                value={issueFilter}
                onChange={(e) => setIssueFilter(e.target.value)}
              >
                <option value="">All</option>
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

          <div className={styles.historyMain} style={{ marginTop: '1rem' }}>
            <h3 className={styles.historyNavTitle}>Issue groups</h3>
            {clusters.length === 0 ? (
              <p className={styles.statusHintMuted}>No failures match filters — good for demo.</p>
            ) : (
              <ul className={styles.historyNavList}>
                {clusters.map((c) => (
                  <li key={c.clusterKey}>
                    <button
                      type="button"
                      className={styles.textToolBtn}
                      style={{ width: '100%', textAlign: 'left', marginBottom: '0.35rem' }}
                      onClick={() => setExpandedCluster(expandedCluster === c.clusterKey ? null : c.clusterKey)}
                    >
                      <strong>{c.issueTypeLabel}</strong> — {c.vendor} · {c.promptId} ({c.count})
                    </button>
                    {expandedCluster === c.clusterKey && (
                      <div className={styles.modeBannerMuted} style={{ marginBottom: '1rem' }}>
                        <p>
                          Source: {c.exampleSourceTitle || '—'}
                          <br />
                          Generated: {c.exampleGeneratedTitle || '—'}
                        </p>
                        {c.exampleQaIssues && <p>QA: {c.exampleQaIssues}</p>}
                        <ul className={styles.historyNavList}>
                          {clusterRows(c).map((row) => (
                            <li key={row.snapshotId}>
                              <Link href={portalTabHref('history', { url: row.productUrl })}>
                                {shortUrl(row.productUrl)}
                              </Link>
                              {' · '}
                              {row.qaStatus}
                              {row.aiScore != null ? ` · ${row.aiScore}` : ''}
                              {' · '}
                              {formatRunFinishedLocal(row.finishedAt)}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}

            <h3 className={styles.historyNavTitle} style={{ marginTop: '1.5rem' }}>
              All current failures
            </h3>
            <table className={styles.lookupTable} style={{ width: '100%', fontSize: '0.9rem' }}>
              <thead>
                <tr>
                  <th>URL</th>
                  <th>Vendor</th>
                  <th>Prompt</th>
                  <th>QA</th>
                  <th>Issue</th>
                </tr>
              </thead>
              <tbody>
                {items.map((row) => (
                  <tr key={row.snapshotId}>
                    <td>
                      <Link href={portalTabHref('history', { url: row.productUrl })}>{shortUrl(row.productUrl)}</Link>
                    </td>
                    <td>{row.vendor}</td>
                    <td>{row.promptId}</td>
                    <td>
                      {row.qaStatus}
                      {row.aiScore != null ? ` (${row.aiScore})` : ''}
                    </td>
                    <td>{row.issueTypeLabel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}