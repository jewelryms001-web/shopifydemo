'use client';

import { BarChart3, RefreshCw, Target } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { RunAnalytics } from '@/lib/run-history';
import { emptyAnalytics } from '@/lib/run-history';
import styles from './portal.module.css';

export function AnalysisTab() {
  const [analytics, setAnalytics] = useState<RunAnalytics>(emptyAnalytics());
  const [sampleSize, setSampleSize] = useState(0);
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch('/api/runs/analytics?limit=500');
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error || 'Failed to load analytics');
      setLoading(false);
      return;
    }
    setConfigured(data.configured !== false);
    setMessage(data.message || null);
    setAnalytics(data.analytics || emptyAnalytics());
    setSampleSize(data.sampleSize ?? 0);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const maxVendor = Math.max(1, ...analytics.byVendor.map((v) => v.count));
  const maxPrompt = Math.max(1, ...analytics.byPrompt.map((p) => p.count));
  const maxCategory = Math.max(1, ...analytics.byCategory.map((c) => c.count));
  const maxDay = Math.max(1, ...analytics.byDay.map((d) => d.count));
  const maxFunnel = Math.max(1, ...analytics.pipelineFunnel.map((f) => f.count));

  return (
    <div className={styles.analysisLayout}>
      <div className={styles.historyToolbar}>
        <p className={styles.analysisIntro}>
          <BarChart3 size={16} aria-hidden />
          Pipeline analytics from Postgres snapshots (sample: {sampleSize || analytics.totalSnapshots}).
        </p>
        <button type="button" className={styles.textToolBtn} onClick={load} disabled={loading}>
          <RefreshCw size={14} className={loading ? styles.spinIcon : ''} aria-hidden />
          Refresh
        </button>
      </div>

      {!configured && (
        <p className={styles.modeBannerMuted}>
          {message || 'Set DATABASE_URL on Render to enable analytics.'}
        </p>
      )}

      {configured && analytics.totalSnapshots === 0 && !loading && (
        <p className={styles.modeBannerMuted}>No data yet — finish at least one Run on the Product tab.</p>
      )}

      {analytics.objectives.length > 0 && (
        <section className={styles.analysisSection}>
          <h2 className={styles.analysisHeading}>
            <Target size={16} aria-hidden />
            Project objectives (roadmap O1–O6)
          </h2>
          <div className={styles.objectiveGrid}>
            {analytics.objectives.map((o) => (
              <article key={o.id} className={styles.objectiveCard}>
                <span className={styles.objectiveId}>{o.id}</span>
                <p className={styles.objectiveLabel}>{o.label}</p>
                <p className={styles.objectiveValue}>{o.value}</p>
                <p className={styles.objectiveDetail}>{o.detail}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      {analytics.pipelineFunnel.length > 0 && (
        <section className={styles.analysisSection}>
          <h2 className={styles.analysisHeading}>Pipeline funnel (snapshot stages)</h2>
          <ul className={styles.barList}>
            {analytics.pipelineFunnel.map((f) => (
              <li key={f.stage}>
                <span className={styles.barLabel}>{f.stage}</span>
                <span className={styles.barTrack}>
                  <span
                    className={styles.barFill}
                    style={{ width: `${(f.count / maxFunnel) * 100}%` }}
                  />
                </span>
                <span className={styles.barCount}>
                  {f.count} ({f.pct}%)
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className={styles.statGrid}>
        <div className={styles.statCard}>
          <span className={styles.statValue}>{analytics.uniqueProductUrls}</span>
          <span className={styles.statLabel}>Unique URLs</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statValue}>{analytics.rerunUrlCount}</span>
          <span className={styles.statLabel}>URLs re-run 2+</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statValue}>{analytics.sheetContractPct}%</span>
          <span className={styles.statLabel}>Sheet contract</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statValue}>{analytics.shopifyPublishPct}%</span>
          <span className={styles.statLabel}>Shopify URL rate</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statValue}>{analytics.qaScore90PlusCount}</span>
          <span className={styles.statLabel}>Score ≥ 90</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statValue}>{analytics.jobsComplete}</span>
          <span className={styles.statLabel}>Jobs complete</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statValue}>{analytics.jobsFailed}</span>
          <span className={styles.statLabel}>Jobs QA fail</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statValue}>
            {analytics.avgAiScore != null ? analytics.avgAiScore : '—'}
          </span>
          <span className={styles.statLabel}>Avg AI score</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statValue}>
            {analytics.avgOverlapPercent != null ? `${analytics.avgOverlapPercent}%` : '—'}
          </span>
          <span className={styles.statLabel}>Avg overlap</span>
        </div>
      </div>

      {analytics.byCategory.length > 0 && (
        <section className={styles.analysisSection}>
          <h2 className={styles.analysisHeading}>By product category</h2>
          <ul className={styles.barList}>
            {analytics.byCategory.map((c) => (
              <li key={c.category}>
                <span className={styles.barLabel}>{c.category}</span>
                <span className={styles.barTrack}>
                  <span
                    className={styles.barFillAccent}
                    style={{ width: `${(c.count / maxCategory) * 100}%` }}
                  />
                </span>
                <span className={styles.barCount}>{c.count}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {analytics.byVendor.length > 0 && (
        <section className={styles.analysisSection}>
          <h2 className={styles.analysisHeading}>By vendor</h2>
          <ul className={styles.barList}>
            {analytics.byVendor.map((v) => (
              <li key={v.vendor}>
                <span className={styles.barLabel}>{v.vendor}</span>
                <span className={styles.barTrack}>
                  <span
                    className={styles.barFill}
                    style={{ width: `${(v.count / maxVendor) * 100}%` }}
                  />
                </span>
                <span className={styles.barCount}>{v.count}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {analytics.byPrompt.length > 0 && (
        <section className={styles.analysisSection}>
          <h2 className={styles.analysisHeading}>By prompt ID</h2>
          <ul className={styles.barList}>
            {analytics.byPrompt.map((p) => (
              <li key={p.promptId}>
                <span className={styles.barLabel}>{p.promptId}</span>
                <span className={styles.barTrack}>
                  <span
                    className={styles.barFillAccent}
                    style={{ width: `${(p.count / maxPrompt) * 100}%` }}
                  />
                </span>
                <span className={styles.barCount}>{p.count}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {analytics.byScrapeStatus.length > 0 && (
        <section className={styles.analysisSection}>
          <h2 className={styles.analysisHeading}>Scrape status</h2>
          <div className={styles.chipRow}>
            {analytics.byScrapeStatus.map((s) => (
              <span key={s.scrapeStatus} className={styles.analysisChip}>
                {s.scrapeStatus} · {s.count}
              </span>
            ))}
          </div>
        </section>
      )}

      {analytics.byQaStatus.length > 0 && (
        <section className={styles.analysisSection}>
          <h2 className={styles.analysisHeading}>QA status mix</h2>
          <div className={styles.chipRow}>
            {analytics.byQaStatus.map((q) => (
              <span key={q.qaStatus} className={styles.analysisChip}>
                {q.qaStatus} · {q.count}
              </span>
            ))}
          </div>
        </section>
      )}

      {analytics.byDay.length > 0 && (
        <section className={styles.analysisSection}>
          <h2 className={styles.analysisHeading}>Runs by day</h2>
          <ul className={styles.barList}>
            {analytics.byDay.map((d) => (
              <li key={d.day}>
                <span className={styles.barLabel}>{d.day}</span>
                <span className={styles.barTrack}>
                  <span
                    className={styles.barFill}
                    style={{ width: `${(d.count / maxDay) * 100}%` }}
                  />
                </span>
                <span className={styles.barCount}>{d.count}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
