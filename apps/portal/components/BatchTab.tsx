'use client';

import { ChevronDown, ChevronRight, Download, FileUp, ListChecks, RefreshCw, Save, Trash2 } from 'lucide-react';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BatchValidatedRow, BatchValidationReport } from '@/lib/batch-validate';
import { BATCH_MAX_URLS } from '@/lib/batch-validate';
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
};

type OpenBatchItem = {
  id: string;
  position: number;
  productUrl: string;
  status: string;
  audienceOverride: string | null;
  titleHint: string | null;
  errorMessage: string | null;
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
  const [mode, setMode] = useState<Mode>('csv');
  const [csvText, setCsvText] = useState('');
  const [csvName, setCsvName] = useState<string | null>(null);
  const [pasteText, setPasteText] = useState('');
  const [batchName, setBatchName] = useState('');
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
        const still = items.some((i) => i.status === 'pending' || i.status === 'queued' || i.status === 'running');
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

  const inputBody = useMemo(() => {
    const base: Record<string, unknown> = { rerunRows: [...rerunRows], audienceOverrides };
    if (mode === 'csv') base.csv = csvText;
    else base.paste = pasteText;
    if (batchName.trim()) base.name = batchName.trim();
    return base;
  }, [mode, csvText, pasteText, rerunRows, audienceOverrides, batchName]);

  const hasInput = mode === 'csv' ? csvText.trim().length > 0 : pasteText.trim().length > 0;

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

  async function check(nextRerun?: Set<number>, nextOverrides?: Record<string, AudiencePick>) {
    setChecking(true);
    setError(null);
    setNotice(null);
    try {
      const body = {
        ...inputBody,
        rerunRows: [...(nextRerun ?? rerunRows)],
        audienceOverrides: nextOverrides ?? audienceOverrides,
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
    void check(next);
  }

  /** Re-validates; peeks are cached server-side so this is quick. */
  function pickAudience(sourceRow: number, value: AudiencePick) {
    const next = { ...audienceOverrides, [String(sourceRow)]: value };
    setAudienceOverrides(next);
    void check(undefined, next);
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
      const failed = Array.isArray(data.dispatch?.failed) ? data.dispatch.failed.length : 0;
      const doneBefore = data.report?.counts?.alreadyDone ?? 0;
      if (started > 0) {
        setNotice(
          `Started ${started} URL${started === 1 ? '' : 's'} in the processing engine (one run each).${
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
            Up to <strong>{BATCH_MAX_URLS} competitor URLs</strong> per batch. Download the template, paste URLs
            in the <strong>Product URL</strong> column, upload, check, save. <strong>Check URLs</strong> also
            reads each page title to guess Men / Women / Kids — override any guess in the Audience column.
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
        {mode === 'csv' ? (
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
              rows={8}
              value={pasteText}
              onChange={(e) => {
                setPasteText(e.target.value);
                resetReport();
              }}
              placeholder={'https://www.fashionnova.com/products/…\nhttps://www.everlane.com/products/…, women'}
              spellCheck={false}
            />
          </label>
        )}
        <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={styles.runBtn}
            onClick={() => check()}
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
                                <p className={styles.batchPeekMeta}>
                                  Live sheet for each URL — refreshes every 4s while something is still running.
                                  Finished rows are saved to History.
                                </p>
                                <table className={styles.historyTable}>
                                  <thead>
                                    <tr>
                                      <th>#</th>
                                      <th>URL</th>
                                      <th>Audience</th>
                                      <th>Status</th>
                                      <th>Sheet now</th>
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
                                                  : item.status === 'running'
                                                    ? styles.historyPillWarn
                                                    : styles.historyPillMuted
                                            }`}
                                          >
                                            {item.status}
                                          </span>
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
