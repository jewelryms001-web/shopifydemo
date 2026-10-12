'use client';

import { RefreshCw, Save, Search, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AudienceChoice } from '@/lib/audience-gender';
import { AudiencePicker } from './AudiencePicker';
import { LookupPreviewResult } from './LookupPreviewResult';
import styles from './portal.module.css';

type DatasetSummary = {
  id: string;
  label: string;
  rowCount: number;
  editable: boolean;
};

type PreviewResponse = {
  enrichment: Record<string, string>;
  matched: {
    lookupSource: 'db' | 'csv';
    vendor: { domain: string; vendor: string } | null;
    productTypeRule: Record<string, string> | null;
    usedUrlCategoryHint: boolean;
    collectionRule: Record<string, string> | null;
    variantPresetId: string;
    promptId: string;
    shopifyCategoryGid: string;
    shopifyCategoryName: string;
    shopifyCategoryPath: string;
    taxonomySource: string;
    taxonomyIndexScore: number | null;
    detectedFromUrl: string | null;
    audienceSource: string;
    genderAmbiguous: boolean;
    searchText?: string;
  };
  starterPack: Record<string, string>;
  sheetWritePreview: Record<string, string>;
  missingKeys: string[];
  missingCriticalKeys: string[];
  inputsUsed?: {
    title?: string;
    description?: string;
    titleFromPeek?: boolean;
    descriptionFromPeek?: boolean;
  };
  lookupSource?: 'db' | 'csv';
};

function objectToKeywordRows(obj: Record<string, string>) {
  return Object.entries(obj).map(([keyword, gid]) => ({ keyword, gid }));
}

function keywordRowsToObject(rows: Record<string, string>[]) {
  const out: Record<string, string> = {};
  for (const r of rows) {
    const k = String(r.keyword || '').trim().toLowerCase();
    const g = String(r.gid || '').trim();
    if (k && g) out[k] = g;
  }
  return out;
}

export function LookupsTab() {
  const [datasets, setDatasets] = useState<DatasetSummary[]>([]);
  const [lookupSource, setLookupSource] = useState<'db' | 'csv'>('csv');
  const [seededInDb, setSeededInDb] = useState(false);
  const [metaLoading, setMetaLoading] = useState(true);
  const [metaError, setMetaError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState('product_type');
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [rowsSource, setRowsSource] = useState<'db' | 'csv'>('csv');
  const [rowsEditable, setRowsEditable] = useState(false);
  const [rowsLoading, setRowsLoading] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const [previewUrl, setPreviewUrl] = useState('');
  const [previewTitle, setPreviewTitle] = useState('');
  const [previewDesc, setPreviewDesc] = useState('');
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewAudience, setPreviewAudience] = useState<AudienceChoice>('auto');

  const loadMeta = useCallback(async () => {
    setMetaLoading(true);
    setMetaError(null);
    const res = await fetch('/api/lookups');
    const data = await res.json();
    if (!res.ok) {
      setMetaError(data.error || 'Could not load lookups');
      setMetaLoading(false);
      return;
    }
    setDatasets(data.datasets ?? []);
    setLookupSource(data.lookupSource === 'db' ? 'db' : 'csv');
    setSeededInDb(Boolean(data.seededInDb));
    setMetaLoading(false);
  }, []);

  const loadDataset = useCallback(async (id: string) => {
    setRowsLoading(true);
    setSaveMessage(null);
    const res = await fetch(`/api/lookups/${id}`);
    const data = await res.json();
    if (!res.ok) {
      setSaveMessage(data.error || 'Load failed');
      setRowsLoading(false);
      return;
    }
    setRowsSource(data.source === 'db' ? 'db' : 'csv');
    setRowsEditable(Boolean(data.editable));

    if (id === 'taxonomy_keywords' && data.rows && typeof data.rows === 'object' && !Array.isArray(data.rows)) {
      const kwRows = objectToKeywordRows(data.rows as Record<string, string>);
      setColumns(['keyword', 'gid']);
      setRows(kwRows);
    } else {
      const list = (Array.isArray(data.rows) ? data.rows : []) as Record<string, string>[];
      const cols = list[0] ? Object.keys(list[0]) : [];
      setColumns(cols);
      setRows(list);
    }
    setRowsLoading(false);
  }, []);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    if (selectedId) loadDataset(selectedId);
  }, [selectedId, loadDataset]);

  const selectedLabel = useMemo(
    () => datasets.find((d) => d.id === selectedId)?.label ?? selectedId,
    [datasets, selectedId],
  );

  async function runPreview() {
    setPreviewLoading(true);
    setPreview(null);
    const res = await fetch('/api/lookups/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: previewUrl,
        title: previewTitle,
        description: previewDesc,
        audienceChoice: previewAudience,
      }),
    });
    const data = await res.json();
    setPreviewLoading(false);
    if (!res.ok) {
      setSaveMessage(data.error || 'Preview failed');
      return;
    }
    setPreview(data as PreviewResponse);
  }

  function updateCell(rowIndex: number, col: string, value: string) {
    setRows((prev) =>
      prev.map((r, i) => (i === rowIndex ? { ...r, [col]: value } : r)),
    );
  }

  function addRow() {
    const blank: Record<string, string> = {};
    for (const c of columns) blank[c] = '';
    setRows((prev) => [...prev, blank]);
  }

  function removeRow(index: number) {
    setRows((prev) => prev.filter((_, i) => i !== index));
  }

  async function saveDataset() {
    setSaveMessage(null);
    const payload =
      selectedId === 'taxonomy_keywords' ? keywordRowsToObject(rows) : rows;
    const res = await fetch(`/api/lookups/${selectedId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rows: payload }),
    });
    const data = await res.json();
    if (!res.ok) {
      setSaveMessage(data.error || 'Save failed');
      return;
    }
    setSaveMessage('Saved — next Product Run uses these rules immediately.');
    await loadMeta();
    await loadDataset(selectedId);
  }

  return (
    <div className={styles.lookupLayout}>
      <section className={styles.lookupHelp}>
        <h2 className={styles.lookupHeading}>How lookups help when scrape fails</h2>
        <p className={styles.lookupHelpText}>
          When you click <strong>Run</strong>, the portal fills the sheet <em>starter pack</em> from
          these tables — before the processing engine handles the URL. That pack sets Vendor, Type, Collection,
          variant sizes/colors, AI Prompt ID, and Shopify taxonomy category from the{' '}
          <strong>URL</strong> (and optional title/description below).
        </p>
        <ol className={styles.lookupHelpList}>
          <li>
            <strong>Lookups (this tab)</strong> — guess the product family from URL keywords so the row
            is never empty.
          </li>
          <li>
            <strong>Scrape</strong> — tries to replace guesses with real title, price, image, variants.
          </li>
          <li>
            <strong>If scrape is thin or blocked</strong> — sheet still has Type, variants, prompt, and
            taxonomy; AI + Shopify can still run using image URL you set or partial scrape.
          </li>
          <li>
            <strong>After Shopify create</strong> — the engine writes back final category Type and Shopify URL
            to the sheet.
          </li>
        </ol>
        <p className={styles.lookupHelpMeta}>
          Live source:{' '}
          <span className={styles.lookupPill}>{lookupSource === 'db' ? 'Postgres' : 'CSV files'}</span>
          {!seededInDb && (
            <span className={styles.lookupWarn}>
              {' '}
              — run seed once on Render:{' '}
              <code className={styles.lookupCode}>npx tsx ../../scripts/seed-portal-lookups.ts</code>
            </span>
          )}
          {lookupSource === 'db' && (
            <span className={styles.lookupWarn}>
              {' '}
              — Postgres is used at Run time. If preview shows empty Vendor / Prompt Title while row
              counts look fine, re-seed from repo CSV (stale or wrong column names in DB).
            </span>
          )}
        </p>
      </section>

      <section className={styles.lookupPreview}>
        <h2 className={styles.lookupHeading}>
          <Search size={18} aria-hidden /> Test a URL
        </h2>
        <p className={styles.lookupHint}>
          Paste a competitor product URL. Add title/description if you want title-keyword rules (e.g.{' '}
          <em>midi dress</em>) to match before scrape runs.
        </p>
        <div className={styles.lookupPreviewFields}>
          <input
            className={styles.lookupInput}
            placeholder="https://…/products/…"
            value={previewUrl}
            onChange={(e) => setPreviewUrl(e.target.value)}
          />
          <input
            className={styles.lookupInput}
            placeholder="Optional title (for title rules)"
            value={previewTitle}
            onChange={(e) => setPreviewTitle(e.target.value)}
          />
          <input
            className={styles.lookupInput}
            placeholder="Optional description snippet"
            value={previewDesc}
            onChange={(e) => setPreviewDesc(e.target.value)}
          />
          <AudiencePicker
            url={previewUrl}
            choice={previewAudience}
            onChange={setPreviewAudience}
            disabled={previewLoading}
          />
          <button
            type="button"
            className={styles.lookupPrimaryBtn}
            disabled={previewLoading || !previewUrl.trim()}
            onClick={runPreview}
          >
            <Sparkles size={16} aria-hidden />
            {previewLoading ? 'Matching…' : 'Preview starter pack'}
          </button>
        </div>

        {preview && (
          <>
            <LookupPreviewResult
              starterPack={preview.sheetWritePreview ?? preview.starterPack}
              matched={preview.matched}
              missingKeys={preview.missingKeys}
              missingCriticalKeys={preview.missingCriticalKeys}
              inputsUsed={preview.inputsUsed}
              lookupSource={preview.lookupSource}
            />
            <h3 className={styles.lookupSubheading}>Rules that matched</h3>
            <ul className={styles.lookupMatchList}>
              <li>
                Vendor:{' '}
                {preview.matched.vendor
                  ? `${preview.matched.vendor.vendor} (${preview.matched.vendor.domain})`
                  : 'none — add domain row'}
              </li>
              <li>
                Product type rule:{' '}
                {preview.matched.productTypeRule?.keyword
                  ? `keyword “${preview.matched.productTypeRule.keyword}” → ${preview.matched.productTypeRule.product_type}`
                  : preview.matched.usedUrlCategoryHint
                    ? 'URL hint (e.g. /dress/)'
                    : 'none'}
              </li>
              <li>
                Collection rule:{' '}
                {preview.matched.collectionRule?.keyword
                  ? `“${preview.matched.collectionRule.keyword}” → ${preview.matched.collectionRule.collection_handle}`
                  : 'from product type row or hint'}
              </li>
              {preview.matched.taxonomyIndexScore != null && (
                <li className={styles.lookupMono}>
                  Taxonomy index score: {preview.matched.taxonomyIndexScore}
                </li>
              )}
            </ul>
          </>
        )}
      </section>

      <section className={styles.lookupEditor}>
        <div className={styles.lookupEditorHead}>
          <h2 className={styles.lookupHeading}>Edit tables</h2>
          <button type="button" className={styles.lookupGhostBtn} onClick={loadMeta} disabled={metaLoading}>
            <RefreshCw size={14} aria-hidden /> Refresh
          </button>
        </div>
        {metaError && <p className={styles.lookupError}>{metaError}</p>}
        <div className={styles.lookupDatasetTabs}>
          {datasets.map((d) => (
            <button
              key={d.id}
              type="button"
              className={d.id === selectedId ? styles.lookupDatasetActive : styles.lookupDatasetTab}
              onClick={() => setSelectedId(d.id)}
            >
              {d.label}
              <span className={styles.lookupDatasetCount}>{d.rowCount}</span>
            </button>
          ))}
        </div>
        <p className={styles.lookupHint}>
          {selectedLabel} — loaded from {rowsSource === 'db' ? 'database' : 'CSV fallback'}.
          {rowsEditable ? ' Edits save to Postgres for the next Run.' : ' Connect Postgres to edit.'}
        </p>

        {rowsLoading ? (
          <p className={styles.statusHintMuted}>Loading rows…</p>
        ) : (
          <>
            <div className={styles.lookupTableWrap}>
              <table className={styles.lookupTable}>
                <thead>
                  <tr>
                    {columns.map((c) => (
                      <th key={c}>{c}</th>
                    ))}
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={columns.length + 1} className={styles.lookupEmpty}>
                        No rows — add one below or run seed script.
                      </td>
                    </tr>
                  ) : (
                    rows.map((row, ri) => (
                      <tr key={ri}>
                        {columns.map((c) => (
                          <td key={c}>
                            <input
                              className={styles.lookupCellInput}
                              value={row[c] ?? ''}
                              onChange={(e) => updateCell(ri, c, e.target.value)}
                              disabled={!rowsEditable}
                            />
                          </td>
                        ))}
                        <td>
                          <button
                            type="button"
                            className={styles.lookupRowDel}
                            disabled={!rowsEditable}
                            onClick={() => removeRow(ri)}
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className={styles.lookupEditorActions}>
              <button type="button" className={styles.lookupGhostBtn} disabled={!rowsEditable} onClick={addRow}>
                Add row
              </button>
              <button
                type="button"
                className={styles.lookupPrimaryBtn}
                disabled={!rowsEditable}
                onClick={saveDataset}
              >
                <Save size={16} aria-hidden /> Save dataset
              </button>
            </div>
          </>
        )}
        {saveMessage && <p className={styles.lookupSaveMsg}>{saveMessage}</p>}
      </section>
    </div>
  );
}
