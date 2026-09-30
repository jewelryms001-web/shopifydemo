'use client';

import { Download, FileUp, ListChecks, RefreshCw, Save, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BatchValidatedRow, BatchValidationReport } from '@/lib/batch-validate';
import { BATCH_MAX_URLS } from '@/lib/batch-validate';
import type { BatchSummary } from '@/lib/batches-pg';
import styles from './portal.module.css';

type Mode = 'csv' | 'paste';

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
    default:
      return { cls: styles.historyPillFail, label: 'Invalid' };
  }
}

export function BatchTab() {
  const [mode, setMode] = useState<Mode>('csv');
  const [csvText, setCsvText] = useState('');
  const [csvName, setCsvName] = useState<string | null>(null);
  const [pasteText, setPasteText] = useState('');
  const [batchName, setBatchName] = useState('');
  const [rerunRows, setRerunRows] = useState<Set<number>>(new Set());
  const [report, setReport] = useState<BatchValidationReport | null>(null);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [batches, setBatches] = useState<BatchSummary[]>([]);
  const [batchesLoading, setBatchesLoading] = useState(true);
  const [dbConfigured, setDbConfigured] = useState(true);
  const fileRef = useRef<HTMLInputElement | null>(null);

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

  const inputBody = useMemo(() => {
    const base: Record<string, unknown> = { rerunRows: [...rerunRows] };
    if (mode === 'csv') base.csv = csvText;
    else base.paste = pasteText;
    if (batchName.trim()) base.name = batchName.trim();
    return base;
  }, [mode, csvText, pasteText, rerunRows, batchName]);

  const hasInput = mode === 'csv' ? csvText.trim().length > 0 : pasteText.trim().length > 0;

  async function onFile(file: File | null) {
    setError(null);
    setReport(null);
    setRerunRows(new Set());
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

  async function check(nextRerun?: Set<number>) {
    setChecking(true);
    setError(null);
    setNotice(null);
    try {
      const body = { ...inputBody, rerunRows: [...(nextRerun ?? rerunRows)] };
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
      setNotice(
        `Saved "${data.batch.name}" with ${data.batch.totalCount} URL${data.batch.totalCount === 1 ? '' : 's'} as ready. Running batches from the portal arrives in the next release — nothing was sent to n8n yet.`,
      );
      setReport(null);
      setCsvText('');
      setCsvName(null);
      setPasteText('');
      setBatchName('');
      setRerunRows(new Set());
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
          Up to <strong>{BATCH_MAX_URLS} competitor URLs</strong> per batch. Download the template, paste URLs
          in the <strong>Product URL</strong> column, upload, check, save.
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
              setReport(null);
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
                setReport(null);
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
              {checking ? 'Checking…' : 'Check URLs'}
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
            {saving ? 'Saving…' : `Save batch${report?.ok ? ` (${report.counts.willRun} URLs)` : ''}`}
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
            {report.counts.submitted} submitted · <strong>{report.counts.willRun} will run</strong> ·{' '}
            {report.counts.duplicates} duplicate · {report.counts.invalid} invalid · {report.counts.alreadyRunning}{' '}
            running · {report.counts.alreadyDone} done before
          </p>

          <div className={styles.historyTableWrap}>
            <table className={styles.historyTable}>
              <thead>
                <tr>
                  <th>Row</th>
                  <th>URL</th>
                  <th>Audience</th>
                  <th>Status</th>
                  <th>Detail</th>
                  <th>Re-run</th>
                </tr>
              </thead>
              <tbody>
                {report.rows.map((row) => {
                  const pill = rowPill(row);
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
                      </td>
                      <td>{row.audienceOverride ?? (row.audienceRaw ? `? ${row.audienceRaw}` : 'infer')}</td>
                      <td>
                        <span className={`${styles.historyPill} ${pill.cls}`}>{pill.label}</span>
                      </td>
                      <td className={styles.statusHintMuted}>
                        {row.reason ?? (row.titleHint ? `Hint: ${row.titleHint}` : '')}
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
                {batches.map((b) => (
                  <tr key={b.id}>
                    <td className={styles.historyTime}>{new Date(b.createdAt).toLocaleString()}</td>
                    <td>{b.name}</td>
                    <td>{b.createdBy || '—'}</td>
                    <td>{b.totalCount}</td>
                    <td>
                      <span className={`${styles.historyPill} ${b.status === 'ready' ? styles.historyPillMuted : styles.historyPillPass}`}>
                        {b.status}
                      </span>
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
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
