'use client';

import { ExternalLink, RefreshCw } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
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

export function HistoryTab() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlParam = searchParams.get('url') || '';

  const [runs, setRuns] = useState<HistoryListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [urlFilter, setUrlFilter] = useState(urlParam);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ProductRecord | null>(null);
  const [detailMeta, setDetailMeta] = useState<HistoryListItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    setUrlFilter(urlParam);
  }, [urlParam]);

  const load = useCallback(async () => {
    setLoading(true);
    setMessage(null);
    const q = urlFilter.trim()
      ? `?limit=150&url=${encodeURIComponent(urlFilter.trim())}`
      : '?limit=150';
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

  const filteredRuns = useMemo(() => {
    if (!urlParam.trim()) return runs;
    const want = urlParam.trim().toLowerCase();
    return runs.filter((r) => r.productUrl.toLowerCase().includes(want));
  }, [runs, urlParam]);

  async function selectRun(run: HistoryListItem) {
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

  function navigateToUrl(url: string) {
    const q = new URLSearchParams();
    q.set('url', url);
    router.push(`/history?${q.toString()}`);
  }

  function clearUrlNav() {
    router.push('/history');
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
        <nav className={styles.historyBreadcrumb} aria-label="History navigation">
          <button type="button" className={styles.historyCrumbBtn} onClick={clearUrlNav}>
            All products
          </button>
          {urlParam && (
            <>
              <span className={styles.historyCrumbSep}>/</span>
              <span className={styles.historyCrumbCurrent}>{shortUrl(urlParam)}</span>
            </>
          )}
        </nav>
        <input
          className={styles.historyFilter}
          type="search"
          placeholder="Filter URL text…"
          value={urlFilter}
          onChange={(e) => setUrlFilter(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') navigateToUrl(urlFilter.trim());
          }}
        />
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
          <aside className={styles.historyNav} aria-label="Products by URL">
            <p className={styles.historyNavTitle}>Products ({urlNav.length})</p>
            <ul className={styles.historyNavList}>
              {urlNav.map((item) => {
                const active =
                  urlParam.trim().toLowerCase() === item.url.trim().toLowerCase() ||
                  (urlParam && item.url.toLowerCase().includes(urlParam.toLowerCase()));
                return (
                  <li key={item.url}>
                    <button
                      type="button"
                      className={[styles.historyNavItem, active ? styles.historyNavItemActive : '']
                        .filter(Boolean)
                        .join(' ')}
                      onClick={() => navigateToUrl(item.url)}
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
            <div className={styles.historyTableWrap}>
              <table className={styles.historyTable}>
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Competitor URL</th>
                    <th>QA tester</th>
                    <th>Title</th>
                    <th>QA</th>
                    <th>Score</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRuns.map((run) => {
                    const selected = selectedId === run.snapshotId;
                    return (
                      <tr
                        key={run.snapshotId}
                        className={selected ? styles.historyRowSelected : styles.historyRowClickable}
                        onClick={() => selectRun(run)}
                      >
                        <td className={styles.historyTime}>
                          {new Date(run.createdAt).toLocaleString()}
                        </td>
                        <td>
                          <a
                            className={styles.historyExternalLink}
                            href={run.productUrl}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {shortUrl(run.productUrl)}
                            <ExternalLink size={12} aria-hidden />
                          </a>
                          <button
                            type="button"
                            className={styles.historyLinkBtn}
                            onClick={(e) => {
                              e.stopPropagation();
                              navigateToUrl(run.productUrl);
                            }}
                          >
                            Filter runs
                          </button>
                        </td>
                        <td>{run.qaTesterName || '—'}</td>
                        <td>{run.title.slice(0, 40)}</td>
                        <td>
                          <span
                            className={`${styles.historyPill} ${statusPill(run.jobStatus, run.qaStatus)}`}
                          >
                            {run.qaStatus}
                          </span>
                        </td>
                        <td>{run.aiScore ?? '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className={styles.historyDetailPane}>
              {!selectedId && (
                <p className={styles.modeBannerMuted}>Click a run to see all snapshot fields.</p>
              )}
              {detailLoading && <p className={styles.statusHintMuted}>Loading snapshot…</p>}
              {detailMeta && detail && !detailLoading && (
                <>
                  <div className={styles.historyDetailHead}>
                    <div>
                      <p className={styles.historyDetailTitle}>{detail.title || 'Untitled'}</p>
                      <p className={styles.historyMono}>
                        Job {detailMeta.jobId} · {detailMeta.jobStatus}
                        {detailMeta.qaTesterName ? ` · QA ${detailMeta.qaTesterName}` : ''}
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
