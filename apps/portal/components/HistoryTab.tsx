'use client';

import { ExternalLink, Eye, RefreshCw } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ProductRecord } from '@/lib/product-types';
import type { RunHistoryRow } from '@/lib/run-history';
import { ProductSnapshotFields } from './ProductSnapshotFields';
import { ShopifyPreviewCard } from './ShopifyPreviewCard';
import styles from './portal.module.css';

type HistoryListItem = Omit<RunHistoryRow, 'payload'> & { hasPayload?: boolean };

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
  const [selectedUrl, setSelectedUrl] = useState<string | null>(urlParam.trim() || null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ProductRecord | null>(null);
  const [detailMeta, setDetailMeta] = useState<HistoryListItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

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
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const urlNav = useMemo(() => {
    const map = new Map<string, { url: string; count: number; lastAt: string; vendor: string }>();
    for (const r of runs) {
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
  }, [runs]);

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
    return runs
      .filter((r) => sameUrl(r.productUrl, selectedUrl))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [runs, selectedUrl]);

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
        <button type="button" className={styles.textToolBtn} onClick={load} disabled={loading}>
          <RefreshCw size={14} className={loading ? styles.spinIcon : ''} aria-hidden />
          Refresh
        </button>
      </div>

      {!configured && (
        <p className={styles.modeBannerMuted}>
          {message ||
            'Postgres not configured. Set DATABASE_URL on Render — snapshots are saved when a Run finishes.'}
        </p>
      )}

      {loading && runs.length === 0 && <p className={styles.statusHintMuted}>Loading run history…</p>}

      {!loading && configured && runs.length === 0 && (
        <p className={styles.modeBannerMuted}>No snapshots yet — finish a Run on the Product tab.</p>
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
                        <th>When</th>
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
                          <td colSpan={6} className={styles.historyEmptyCell}>
                            No runs for this URL in the latest batch.
                          </td>
                        </tr>
                      )}
                      {runsForSelectedUrl.map((run) => {
                        const viewing = selectedId === run.snapshotId;
                        return (
                          <tr key={run.snapshotId} className={viewing ? styles.historyRowSelected : undefined}>
                            <td className={styles.historyTime}>
                              {new Date(run.createdAt).toLocaleString()}
                            </td>
                            <td>{run.qaTesterName || '—'}</td>
                            <td>{run.title.slice(0, 48)}</td>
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
                      <p className={styles.historyMono}>
                        {new Date(detailMeta.createdAt).toLocaleString()} · Job {detailMeta.jobId} ·{' '}
                        {detailMeta.jobStatus}
                        {detailMeta.qaTesterName ? ` · ${detailMeta.qaTesterName}` : ''}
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
