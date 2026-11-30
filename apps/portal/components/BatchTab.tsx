'use client';

import {
  ChevronDown,
  ChevronRight,
  Download,
  FileUp,
  ListChecks,
  Octagon,
  RefreshCw,
  Save,
  Square,
  Trash2,
} from 'lucide-react';
import { HistoryRunDuration } from './HistoryRunDuration';
import { formatElapsedMs, formatRunDurationLabel } from '@/lib/run-progress-ui';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BatchUploadMode } from '@/lib/batch-request';
import type { BatchValidatedRow, BatchValidationReport } from '@/lib/batch-validate';
import { BATCH_MAX_URLS, BATCH_QUICK_MAX, normalizePasteUrls } from '@/lib/batch-validate';
import type { BatchSummary } from '@/lib/batches-pg';
import { peekAudienceLabel } from '@/lib/product-peek-types';
import styles from './portal.module.css';

type Mode = 'csv' | 'paste';
type AudiencePick = '' | 'men' | 'women' | 'kids' | 'unisex';

const AUDIENCE_PICKS: { value: AudiencePick; label: string }[] = [
  { value: '', label: 'Infer' },
  { value: 'men', label: 'Men' },
  { value: 'women', label: 'Women' },
  { value: 'kids', label: 'Kids' },
  { value: 'unisex', label: 'Unisex' },
];

type BatchLive = {
  title: string;
  scrapeStatus: string;
  qaStatus: string;
  aiScore: string;
  shopifyProductUrl: string;
  imageUrl: string;
  sheetTerminal?: boolean;
  waitingForShopify?: boolean;
};

type OpenBatchItem = {
  id: string;
  position: number;
  productUrl: string;
  status: string;
  audienceOverride: string | null;
  titleHint: string | null;
  errorMessage: string | null;
  jobId: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  peek: { title?: string } | null;
  live: BatchLive | null;
};

type OpenBatch = {
  batch: BatchSummary;
  items: OpenBatchItem[];
};

/** One-line explanation under the Audience select. */
function audienceCell(row: BatchValidatedRow) {
  const a = row.peek?.audience;
  if (!row.peek || !a) return null;
  if (row.audienceSource === 'manual') return 'Your pick';
  if (row.audienceResolved && row.audienceSource === 'url') return 'From URL path';
  if (row.audienceResolved) return `Page → ${peekAudienceLabel(a)}`;
  if (a.gender) return `Guess ${peekAudienceLabel(a)} — too low, pick one`;
  return row.peek.ok ? 'No audience words on page' : 'Page not readable';
}

function shortUrl(url: string) {
  try {
    const u = new URL(url);
    const path = u.pathname.length > 44 ? `${u.pathname.slice(0, 44)}…` : u.pathname;
    return `${u.hostname}${path}${u.search ? ' ?' : ''}`;
  } catch {
    return url.length > 56 ? `${url.slice(0, 56)}…` : url;
  }
}

function rowPill(row: BatchValidatedRow) {
  switch (row.status) {
    case 'ok':
      return { cls: styles.historyPillPass, label: 'Will run' };
    case 'already_done':
      return row.willRun
        ? { cls: styles.historyPillPass, label: 'Re-run' }
        : { cls: styles.historyPillMuted, label: 'Done before' };
    case 'duplicate':
      return { cls: styles.historyPillMuted, label: 'Duplicate' };
    case 'already_running':
      return { cls: styles.historyPillFail, label: 'Running now' };
    case 'blocked_host':
      return { cls: styles.historyPillFail, label: 'Blocked' };
    case 'needs_audience':
      return { cls: styles.historyPillWarn, label: 'Pick audience' };
    default:
      return { cls: styles.historyPillFail, label: 'Invalid' };
  }
}

function lookupsLine(row: BatchValidatedRow) {
  const l = row.peek?.lookups;
  if (!l || !row.audienceResolved) return '';
  const parts: string[] = [];
  if (l.productCategory) parts.push(l.productCategory);
  if (l.collection) parts.push(parts.length ? `→ ${l.collection}` : l.collection);
  if (l.promptId) parts.push(parts.length ? `· ${l.promptId}` : l.promptId);
  return parts.join(' ');
}

export function BatchTab() {
  const [batchMode, setBatchMode] = useState<BatchUploadMode>('quick');
  const [mode, setMode] = useState<Mode>('paste');
  const [csvText, setCsvText] = useState('');
  const [csvName, setCsvName] = useState<string | null>(null);
  const [pasteText, setPasteText] = useState('');
  const [batchName, setBatchName] = useState('');
  /** Parallel n8n runs (user-controlled; server clamps to URL count). */
  const [engineSlots, setEngineSlots] = useState(BATCH_QUICK_MAX);
  const [rerunRows, setRerunRows] = useState<Set<number>>(new Set());
  const [audienceOverrides, setAudienceOverrides] = useState<Record<string, AudiencePick>>({});
  const [report, setReport] = useState<BatchValidationReport | null>(null);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [batches, setBatches] = useState<BatchSummary[]>([]);
  const [batchesLoading, setBatchesLoading] = useState(true);
  const [dbConfigured, setDbConfigured] = useState(true);
  const [openBatchId, setOpenBatchId] = useState<string | null>(null);
  const [openBatch, setOpenBatch] = useState<OpenBatch | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const autoOpened = useRef(false);
  const lastNormalizedPaste = useRef('');

  const urlCap = batchMode === 'quick' ? BATCH_QUICK_MAX : BATCH_MAX_URLS;
  const slotChoices = useMemo(
    () => Array.from({ length: urlCap }, (_, i) => i + 1),
    [urlCap],
  );

  useEffect(() => {
    setEngineSlots((s) => Math.min(urlCap, Math.max(1, s)));
  }, [urlCap]);

  const loadBatches = useCallback(async () => {
    setBatchesLoading(true);
    try {
      const res = await fetch('/api/batches');
      const data = await res.json();
      if (res.ok) {
        setBatches(data.batches || []);
        setDbConfigured(data.configured !== false);
      }
    } finally {
      setBatchesLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBatches();
  }, [loadBatches]);

  useEffect(() => {
    if (autoOpened.current) return;
    const running = batches.find((b) => b.status === 'running');
    if (!running) return;
    autoOpened.current = true;
    setOpenBatchId(running.id);
  }, [batches]);

  useEffect(() => {
    if (!openBatchId) {
      setOpenBatch(null);
      return;
    }
    let cancelled = false;
    let timer = 0;
    async function tick() {
      try {
        const res = await fetch(`/api/batches/${openBatchId}`);
        const data = await res.json();
        if (cancelled || !res.ok) return;
        setOpenBatch(data as OpenBatch);
        setBatches((prev) => prev.map((b) => (b.id === data.batch?.id ? data.batch : b)));
        const items = (data.items || []) as OpenBatchItem[];
        const batchStatus = String(data.batch?.status || '');
        const stillItem = items.some(
          (i) =>
            i.status === 'pending' ||
            i.status === 'queued' ||
            i.status === 'running' ||
            (i.live?.sheetTerminal && i.status !== 'complete' && i.status !== 'failed'),
        );
        const still = batchStatus === 'running' || stillItem;
        if (still) timer = window.setTimeout(tick, 4000);
      } catch {
        /* next manual refresh */
      }
    }
    void tick();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [openBatchId]);

  async function cancelOpenBatch(batchId: string) {
    if (!window.confirm('Cancel remaining URLs in this batch? In-flight n8n runs may keep going on the sheet.')) {
      return;
    }
    try {
      const res = await fetch(`/api/batches/${batchId}/cancel`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Cancel failed');
      await loadBatches();
      if (openBatchId === batchId) {
        const fresh = await fetch(`/api/batches/${batchId}`);
        const payload = await fresh.json();
        if (fresh.ok) setOpenBatch(payload as OpenBatch);
      }
      setNotice('Batch cancelled — pending URLs skipped.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Cancel failed');
    }
  }

  async function stopBatchItem(jobId: string, batchId: string) {
    try {
      const res = await fetch(`/api/jobs/${jobId}/cancel`, { method: 'POST' });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Stop failed');
      }
      const fresh = await fetch(`/api/batches/${batchId}`);
      const payload = await fresh.json();
      if (fresh.ok) setOpenBatch(payload as OpenBatch);
      setNotice('Stopped portal tracking for this URL (n8n may still finish on the sheet).');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Stop failed');
    }
  }

  function batchItemDuration(item: OpenBatchItem): string {
    const startMs = item.startedAt ? new Date(item.startedAt).getTime() : NaN;
    if (!Number.isFinite(startMs)) return '—';
    if (item.finishedAt) {
      const endMs = new Date(item.finishedAt).getTime();
      if (Number.isFinite(endMs)) return formatRunDurationLabel(endMs - startMs);
    }
    if (item.status === 'running' || item.status === 'queued') {
      return formatElapsedMs(Date.now() - startMs);
    }
    return '—';
  }

  const inputBody = useMemo(() => {
    const base: Record<string, unknown> = {
      mode: batchMode,
      concurrencyLimit: engineSlots,
      rerunRows: [...rerunRows],
      audienceOverrides,
    };
    if (batchMode === 'full' && mode === 'csv') base.csv = csvText;
    else base.paste = pasteText;
    if (batchName.trim()) base.name = batchName.trim();
    return base;
  }, [batchMode, mode, csvText, pasteText, rerunRows, audienceOverrides, batchName, engineSlots]);

  const hasInput =
    batchMode === 'full' && mode === 'csv' ? csvText.trim().length > 0 : pasteText.trim().length > 0;

  function onPasteBoxChange(next: string) {
    const changedSet = next.trim() !== lastNormalizedPaste.current.trim();
    setPasteText(next);
    if (changedSet) resetReport();
  }

  function onPasteBoxBlur() {
    const { text } = normalizePasteUrls(pasteText, urlCap);
    if (text !== pasteText.trim() && text !== pasteText) {
      lastNormalizedPaste.current = text;
      setPasteText(text);
    } else {
      lastNormalizedPaste.current = pasteText;
    }
  }

  function onPasteEvent(raw: string) {
    const existing = pasteText.trim();
    const merged = existing ? `${existing}\n${raw.trim()}` : raw;
    const { text, trimmed, deduped } = normalizePasteUrls(merged, urlCap);
    lastNormalizedPaste.current = text;
    setPasteText(text);
    resetReport();
    if (trimmed > 0 || deduped > 0) {
      setNotice(
        [
          trimmed > 0 ? `Kept first ${urlCap} URLs.` : '',
          deduped > 0 ? `${deduped} duplicate${deduped === 1 ? '' : 's'} removed.` : '',
        ]
          .filter(Boolean)
          .join(' '),
      );
    }
  }

  function resetReport() {
    setReport(null);
    setRerunRows(new Set());
    setAudienceOverrides({});
  }

  async function onFile(file: File | null) {
    setError(null);
    resetReport();
    if (!file) {
      setCsvText('');
      setCsvName(null);
      return;
    }
    if (!/\.csv$/i.test(file.name) && file.type !== 'text/csv') {
      setError('Upload a .csv file (download the template first). Excel files are not supported yet.');
      return;
    }
    const text = await file.text();
    setCsvText(text);
    setCsvName(file.name);
  }

  async function check(
    nextRerun?: Set<number>,
    nextOverrides?: Record<string, AudiencePick>,
    opts?: { recheck?: boolean },
  ) {
    setChecking(true);
    setError(null);
    if (!opts?.recheck) setNotice(null);
    try {
      const body = {
        ...inputBody,
        rerunRows: [...(nextRerun ?? rerunRows)],
        audienceOverrides: nextOverrides ?? audienceOverrides,
        recheck: opts?.recheck ? true : undefined,
      };
      const res = await fetch('/api/batches/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Validation failed');
        setReport(null);
        return;
      }
      setReport(data.report as BatchValidationReport);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Validation failed');
    } finally {
      setChecking(false);
    }
  }

  function toggleRerun(sourceRow: number) {
    const next = new Set(rerunRows);
    if (next.has(sourceRow)) next.delete(sourceRow);
    else next.add(sourceRow);
    setRerunRows(next);
    void check(next, undefined, { recheck: Boolean(report) });
  }

  function pickAudience(sourceRow: number, value: AudiencePick) {
    const next = { ...audienceOverrides, [String(sourceRow)]: value };
    setAudienceOverrides(next);
    void check(undefined, next, { recheck: Boolean(report) });
  }

  function currentPick(row: BatchValidatedRow): AudiencePick {
    const ui = audienceOverrides[String(row.sourceRow)];
    if (ui !== undefined) return ui;
    const resolved = row.audienceResolved;
    if (resolved === 'men' || resolved === 'women' || resolved === 'kids' || resolved === 'unisex') {
      return resolved;
    }
    return '';
  }

  async function saveBatch() {
    if (!report?.ok) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/batches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(inputBody),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not save batch');
        if (data.report) setReport(data.report as BatchValidationReport);
        return;
      }
      const started = Array.isArray(data.dispatch?.started) ? data.dispatch.started.length : 0;
      const queuedPending =
        typeof data.dispatch?.queuedPending === 'number' ? data.dispatch.queuedPending : 0;
      const failed = Array.isArray(data.dispatch?.failed) ? data.dispatch.failed.length : 0;
      const slots = data.batch?.concurrencyLimit ?? BATCH_QUICK_MAX;
      const doneBefore = data.report?.counts?.alreadyDone ?? 0;
      if (started > 0 || queuedPending > 0) {
        setNotice(
          `Engine: ${started} started now (max ${slots} at a time).${
            queuedPending > 0 ? ` ${queuedPending} waiting in queue.` : ''
          }${
            doneBefore
              ? ` ${doneBefore} already finished — tick Re-run if you want those again.`
              : ''
          }${failed ? ` ${failed} could not start.` : ''}`,
        );
      } else if (failed > 0) {
        setError(data.dispatch.failed.map((f: { error?: string }) => f.error).filter(Boolean).join(' · ') || 'Could not start engine');
      } else {
        setNotice(
          `Saved "${data.batch.name}". Nothing was sent to the engine${
            doneBefore ? ` — ${doneBefore} URL${doneBefore === 1 ? '' : 's'} already finished (tick Re-run)` : ''
          }.`,
        );
      }
      resetReport();
      setCsvText('');
      setCsvName(null);
      setPasteText('');
      setBatchName('');
      if (fileRef.current) fileRef.current.value = '';
      await loadBatches();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save batch');
    } finally {
      setSaving(false);
    }
  }

  async function removeBatch(b: BatchSummary) {
    if (!window.confirm(`Delete batch "${b.name}"? This only removes the saved list.`)) return;
    const res = await fetch(`/api/batches/${b.id}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || 'Could not delete batch');
      return;
    }
    await loadBatches();
  }

  return (
    <div className={styles.historyLayout}>
      <div className={styles.historyToolbar}>
        <p className={styles.analysisIntro}>
          <ListChecks size={16} aria-hidden />
          <span>
            <strong>Quick test</strong> — paste up to <strong>{BATCH_QUICK_MAX} URLs</strong>. Choose how many n8n runs
            happen <strong>at once</strong> (e.g. 4 slots → URL 5 waits in queue). <strong>Full batch</strong> — CSV up
            to <strong>{BATCH_MAX_URLS}</strong>.
            Check reads each page for Men / Women / Kids; <strong>Recheck</strong> refreshes Postgres history without
            re-scraping pages.
          </span>
        </p>
        <a className={styles.textToolBtn} href="/api/batches/template" download>
          <Download size={14} aria-hidden />
          Download CSV template
        </a>
      </div>

      {!dbConfigured && (
        <p className={styles.modeBannerMuted}>
          Postgres is not configured — batches need DATABASE_URL on Render. You can still check a list below.
        </p>
      )}

      <section className={styles.analyticsFilters} aria-label="Batch input">
        <label className={styles.analyticsFilterField}>
          Batch type
          <select
            className={styles.analyticsSelect}
            value={batchMode}
            onChange={(e) => {
              const next = e.target.value as BatchUploadMode;
              setBatchMode(next);
              if (next === 'quick') setMode('paste');
              resetReport();
              setError(null);
              setNotice(null);
            }}
          >
            <option value="quick">Quick test (paste, max {BATCH_QUICK_MAX})</option>
            <option value="full">Full batch (CSV or paste, max {BATCH_MAX_URLS})</option>
          </select>
        </label>
        {batchMode === 'full' && (
          <label className={styles.analyticsFilterField}>
            Input
            <select
              className={styles.analyticsSelect}
              value={mode}
              onChange={(e) => {
                setMode(e.target.value as Mode);
                resetReport();
                setError(null);
              }}
            >
              <option value="csv">CSV file (template)</option>
              <option value="paste">Paste URLs (one per line)</option>
            </select>
          </label>
        )}
        <label className={styles.analyticsFilterField}>
          Batch name (optional)
          <input
            className={styles.analyticsSelect}
            value={batchName}
            onChange={(e) => setBatchName(e.target.value)}
            placeholder="e.g. Fashion Nova womens jeans"
            maxLength={120}
          />
        </label>
        <label className={styles.analyticsFilterField}>
          n8n runs at a time
          <select
            className={styles.analyticsSelect}
            value={engineSlots}
            onChange={(e) => setEngineSlots(Number(e.target.value))}
            aria-label="How many n8n executions may run in parallel for this batch"
          >
            {slotChoices.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <span className={styles.statusHintMuted}>
            {report?.counts.willRun
              ? `Up to ${Math.min(engineSlots, report.counts.willRun)} parallel for ${report.counts.willRun} URL${
                  report.counts.willRun === 1 ? '' : 's'
                } — extra URLs wait for a free slot.`
              : `Max ${engineSlots} parallel runs (cannot exceed URL count).`}
          </span>
        </label>
        {batchMode === 'full' && mode === 'csv' ? (
          <label className={styles.analyticsFilterField} style={{ gridColumn: '1 / -1' }}>
            CSV file
            <input
              ref={fileRef}
              className={styles.analyticsSelect}
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => onFile(e.target.files?.[0] ?? null)}
            />
            <span className={styles.statusHintMuted}>
              {csvName ? `Loaded ${csvName}` : 'Header row must include "Product URL". Optional: Audience, Title hint.'}
            </span>
          </label>
        ) : (
          <label className={styles.analyticsFilterField} style={{ gridColumn: '1 / -1' }}>
            URLs
            <textarea
              className={styles.authInput}
              rows={batchMode === 'quick' ? 6 : 8}
              value={pasteText}
              onChange={(e) => onPasteBoxChange(e.target.value)}
              onBlur={onPasteBoxBlur}
              onPaste={(e) => {
                const raw = e.clipboardData.getData('text');
                if (raw.includes('http')) {
                  e.preventDefault();
                  onPasteEvent(raw);
                }
              }}
              placeholder={
                batchMode === 'quick'
                  ? `One URL per line — or paste another URL anytime (appends, does not replace)\nhttps://www.everlane.com/products/…`
                  : 'https://www.fashionnova.com/products/…\nhttps://www.everlane.com/products/…, women'
              }
              spellCheck={false}
            />
          </label>
        )}
        <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={styles.runBtn}
            onClick={() => {
              const t = normalizePasteUrls(pasteText, urlCap).text;
              if (t !== pasteText) {
                lastNormalizedPaste.current = t;
                setPasteText(t);
              }
              void check();
            }}
            disabled={!hasInput || checking}
          >
            <span className={styles.runBtnInner}>
              {checking ? <RefreshCw size={16} className={styles.spinIcon} aria-hidden /> : <FileUp size={16} aria-hidden />}
              {checking ? 'Checking & reading pages…' : 'Check URLs'}
            </span>
          </button>
          <button
            type="button"
            className={styles.textToolBtn}
            onClick={() => void check(undefined, undefined, { recheck: true })}
            disabled={!report || !hasInput || checking}
            title="Re-read run history from Postgres; keeps cached page titles"
          >
            <RefreshCw size={14} aria-hidden />
            Recheck
          </button>
          <button
            type="button"
            className={styles.textToolBtn}
            onClick={saveBatch}
            disabled={!report?.ok || saving || !dbConfigured}
            title={!report?.ok ? 'Run Check URLs first — saving needs a clean report' : undefined}
          >
            <Save size={14} aria-hidden />
            {saving ? 'Starting…' : `Run batch${report?.ok ? ` (${report.counts.willRun} URLs)` : ''}`}
          </button>
        </div>
      </section>

      {error && <p className={styles.errorBanner}>{error}</p>}
      {notice && <p className={styles.modeBannerMuted}>{notice}</p>}

      {report && (
        <>
          {report.blockingErrors.map((msg) => (
            <p key={msg} className={styles.errorBanner}>
              {msg}
            </p>
          ))}
          {report.warnings.map((msg) => (
            <p key={msg} className={styles.modeBannerMuted} style={{ margin: 0 }}>
              {msg}
            </p>
          ))}
          <p className={styles.analysisIntro}>
            <span>
              {report.counts.submitted} submitted · <strong>{report.counts.willRun} will run</strong> ·{' '}
              {report.counts.duplicates} duplicate · {report.counts.invalid} invalid · {report.counts.alreadyRunning}{' '}
              running · {report.counts.alreadyDone} done before
              {report.counts.needsAudience > 0 && (
                <>
                  {' · '}
                  <strong>{report.counts.needsAudience} need audience</strong>
                </>
              )}
            </span>
          </p>

          <div className={styles.historyTableWrap}>
            <table className={styles.historyTable}>
              <thead>
                <tr>
                  <th>Row</th>
                  <th>URL · page title</th>
                  <th>Audience</th>
                  <th>Status</th>
                  <th>Detail</th>
                  <th>Re-run</th>
                </tr>
              </thead>
              <tbody>
                {report.rows.map((row) => {
                  const pill = rowPill(row);
                  const canPick =
                    row.status === 'ok' || row.status === 'needs_audience' || row.status === 'already_done';
                  const guess = audienceCell(row);
                  const lookups = lookupsLine(row);
                  return (
                    <tr key={`${row.sourceRow}-${row.url}`}>
                      <td className={styles.historyTime}>{row.sourceRow}</td>
                      <td>
                        <a
                          className={styles.historyMono}
                          href={row.url}
                          target="_blank"
                          rel="noreferrer"
                          title={row.url}
                        >
                          {shortUrl(row.url)}
                        </a>
                        {row.peek?.title && (
                          <span className={styles.batchPeekTitle} title={row.peek.title}>
                            {row.peek.title}
                          </span>
                        )}
                        {row.peek && !row.peek.ok && (
                          <span className={styles.batchPeekMeta}>
                            Page read failed: {row.peek.error ?? 'unknown'} — the engine will still try its own scrape
                          </span>
                        )}
                        {row.peek?.ok && row.peek.productType && (
                          <span className={styles.batchPeekMeta}>
                            Store type: {row.peek.productType}
                            {row.peek.vendor ? ` · ${row.peek.vendor}` : ''}
                          </span>
                        )}
                      </td>
                      <td>
                        {canPick ? (
                          <select
                            className={styles.batchAudienceSelect}
                            value={currentPick(row)}
                            onChange={(e) => pickAudience(row.sourceRow, e.target.value as AudiencePick)}
                            disabled={checking}
                            aria-label={`Audience for row ${row.sourceRow}`}
                          >
                            {AUDIENCE_PICKS.map((o) => (
                              <option key={o.value || 'infer'} value={o.value}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span>{row.audienceOverride ?? (row.audienceRaw ? `? ${row.audienceRaw}` : '—')}</span>
                        )}
                        {row.audienceRaw && !row.audienceOverride && currentPick(row) === '' && (
                          <span className={styles.batchAudienceGuess}>File said “{row.audienceRaw}” — not recognised</span>
                        )}
                        {guess && <span className={styles.batchAudienceGuess}>{guess}</span>}
                      </td>
                      <td>
                        <span className={`${styles.historyPill} ${pill.cls}`}>{pill.label}</span>
                      </td>
                      <td className={styles.statusHintMuted}>
                        {row.reason ?? (row.titleHint ? `Hint: ${row.titleHint}` : '')}
                        {!row.reason && lookups && <span title="Type → collection · prompt">{lookups}</span>}
                        {row.lastRun && (
                          <>
                            {' '}
                            · last {new Date(row.lastRun.at).toLocaleDateString()}
                            {row.lastRun.qaStatus ? ` · QA ${row.lastRun.qaStatus}` : ''}
                            {row.lastRun.shopifyProductUrl && (
                              <>
                                {' · '}
                                <a href={row.lastRun.shopifyProductUrl} target="_blank" rel="noreferrer">
                                  Shopify
                                </a>
                              </>
                            )}
                          </>
                        )}
                      </td>
                      <td>
                        {row.status === 'already_done' && (
                          <input
                            type="checkbox"
                            checked={rerunRows.has(row.sourceRow)}
                            onChange={() => toggleRerun(row.sourceRow)}
                            aria-label={`Re-run row ${row.sourceRow}`}
                            disabled={checking}
                          />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      <section>
        <div className={styles.historyToolbar}>
          <p className={styles.analysisIntro}>Saved batches</p>
          <button type="button" className={styles.textToolBtn} onClick={loadBatches} disabled={batchesLoading}>
            <RefreshCw size={14} className={batchesLoading ? styles.spinIcon : ''} aria-hidden />
            Refresh
          </button>
        </div>
        {batchesLoading && batches.length === 0 && (
          <p className={styles.statusHintMuted}>Loading batches…</p>
        )}
        {!batchesLoading && batches.length === 0 && (
          <p className={styles.modeBannerMuted}>No batches saved yet.</p>
        )}
        {batches.length > 0 && (
          <div className={styles.historyTableWrap}>
            <table className={styles.historyTable}>
              <thead>
                <tr>
                  <th>Created</th>
                  <th>Name</th>
                  <th>By</th>
                  <th>URLs</th>
                  <th>Status</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {batches.map((b) => {
                  const open = openBatchId === b.id;
                  const pill =
                    b.status === 'running'
                      ? styles.historyPillWarn
                      : b.status === 'failed'
                        ? styles.historyPillFail
                        : b.status === 'complete'
                          ? styles.historyPillPass
                          : styles.historyPillMuted;
                  return (
                    <Fragment key={b.id}>
                      <tr>
                        <td className={styles.historyTime}>{new Date(b.createdAt).toLocaleString()}</td>
                        <td>
                          <button
                            type="button"
                            className={styles.textToolBtn}
                            onClick={() => setOpenBatchId(open ? null : b.id)}
                            aria-expanded={open}
                          >
                            {open ? <ChevronDown size={14} aria-hidden /> : <ChevronRight size={14} aria-hidden />}
                            {b.name}
                          </button>
                        </td>
                        <td>{b.createdBy || '—'}</td>
                        <td>
                          {b.completeCount}/{b.totalCount}
                          {b.failedCount > 0 ? ` · ${b.failedCount} failed` : ''}
                        </td>
                        <td>
                          <span className={`${styles.historyPill} ${pill}`}>{b.status}</span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className={styles.textToolBtn}
                            onClick={() => removeBatch(b)}
                            disabled={b.status === 'running'}
                          >
                            <Trash2 size={14} aria-hidden />
                            Delete
                          </button>
                        </td>
                      </tr>
                      {open && (
                        <tr className={styles.historyDetailRow}>
                          <td colSpan={6}>
                            {!openBatch && <p className={styles.statusHintMuted}>Loading live sheet…</p>}
                            {openBatch && openBatch.batch.id === b.id && (
                              <>
                                <div className={styles.historyToolbar}>
                                  <p className={styles.batchPeekMeta} style={{ margin: 0 }}>
                                    Up to <strong>{openBatch.batch.concurrencyLimit}</strong> n8n run
                                    {openBatch.batch.concurrencyLimit === 1 ? '' : 's'} in parallel; extra URLs wait
                                    until a slot opens. Status updates while the batch runs.
                                  </p>
                                  {openBatch.batch.status === 'running' && (
                                    <button
                                      type="button"
                                      className={styles.textToolBtn}
                                      onClick={() => void cancelOpenBatch(openBatch.batch.id)}
                                    >
                                      <Octagon size={14} aria-hidden />
                                      Cancel remaining
                                    </button>
                                  )}
                                </div>
                                <table className={styles.historyTable}>
                                  <thead>
                                    <tr>
                                      <th>#</th>
                                      <th>URL</th>
                                      <th>Audience</th>
                                      <th>Status</th>
                                      <th>Run time</th>
                                      <th>Sheet now</th>
                                      <th aria-label="Actions" />
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {openBatch.items.map((item) => (
                                      <tr key={item.id}>
                                        <td className={styles.historyTime}>{item.position}</td>
                                        <td>
                                          <a className={styles.historyMono} href={item.productUrl} target="_blank" rel="noreferrer">
                                            {shortUrl(item.productUrl)}
                                          </a>
                                          {(item.live?.title || item.peek?.title || item.titleHint) && (
                                            <span className={styles.batchPeekTitle}>
                                              {item.live?.title || item.peek?.title || item.titleHint}
                                            </span>
                                          )}
                                        </td>
                                        <td>{item.audienceOverride || '—'}</td>
                                        <td>
                                          <span
                                            className={`${styles.historyPill} ${
                                              item.status === 'complete'
                                                ? styles.historyPillPass
                                                : item.status === 'failed'
                                                  ? styles.historyPillFail
                                                  : item.status === 'running' || item.status === 'queued'
                                                    ? styles.historyPillWarn
                                                    : styles.historyPillMuted
                                            }`}
                                          >
                                            {item.status}
                                          </span>
                                          {item.live?.waitingForShopify && item.status === 'running' && (
                                            <span className={styles.batchPeekMeta}> · Shopify step</span>
                                          )}
                                          {item.live?.sheetTerminal &&
                                            item.status !== 'complete' &&
                                            item.status !== 'failed' && (
                                              <span className={styles.batchPeekMeta}> · syncing…</span>
                                            )}
                                        </td>
                                        <td className={styles.historyTime}>
                                          {item.finishedAt && item.startedAt ? (
                                            <HistoryRunDuration
                                              durationMs={
                                                new Date(item.finishedAt).getTime() -
                                                new Date(item.startedAt).getTime()
                                              }
                                              finishedAt={item.finishedAt}
                                              variant="table"
                                              qaFail={item.status === 'failed'}
                                            />
                                          ) : item.status === 'running' || item.status === 'queued' ? (
                                            <span className={styles.historyDurationBadge}>{batchItemDuration(item)}</span>
                                          ) : (
                                            '—'
                                          )}
                                        </td>
                                        <td className={styles.statusHintMuted}>
                                          {item.live?.scrapeStatus ? `Scrape ${item.live.scrapeStatus}` : 'Waiting for engine to update the sheet'}
                                          {item.live?.qaStatus ? ` · QA ${item.live.qaStatus}` : ''}
                                          {item.live?.aiScore ? ` · ${item.live.aiScore}` : ''}
                                          {item.live?.shopifyProductUrl?.startsWith('http') && (
                                            <>
                                              {' · '}
                                              <a href={item.live.shopifyProductUrl} target="_blank" rel="noreferrer">
                                                Shopify
                                              </a>
                                            </>
                                          )}
                                          {item.errorMessage ? ` · ${item.errorMessage}` : ''}
                                        </td>
                                        <td>
                                          {item.jobId && (item.status === 'running' || item.status === 'queued') && (
                                            <button
                                              type="button"
                                              className={[styles.ghostBtn, styles.stopSideBtn].join(' ')}
                                              title="Stop portal tracking for this URL"
                                              onClick={() => void stopBatchItem(item.jobId!, openBatch.batch.id)}
                                            >
                                              <Square size={12} aria-hidden />
                                              Stop
                                            </button>
                                          )}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </>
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
      </section>
    </div>
  );
}
