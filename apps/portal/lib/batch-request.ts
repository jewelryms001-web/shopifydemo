import {
  rowsFromCsv,
  rowsFromJson,
  rowsFromPaste,
  type BatchInputRow,
} from './batch-validate';

export type BatchUploadMode = 'quick' | 'full';

export type BatchUploadBody = {
  /** Quick test = paste, max 5 URLs; full = CSV or paste up to 30. */
  mode?: BatchUploadMode;
  /** Raw CSV text (client reads the file and sends its contents). */
  csv?: string;
  /** Paste box: one URL per line. */
  paste?: string;
  /** JSON payload `{ urls: [] }` or `{ rows: [] }`. */
  json?: unknown;
  /** Source rows the user ticked to re-run although they finished earlier. */
  rerunRows?: number[];
  /** Per-row audience picked in the report UI: `{ "<sourceRow>": "men" | "women" | "kids" | "" }`. */
  audienceOverrides?: Record<string, string>;
  /** Skip the page peek (pure validation only). Default: peek. */
  peek?: boolean;
  /** Re-run validation; page peeks use the in-process cache when still warm. */
  recheck?: boolean;
  /** Parallel n8n executions for this batch (portal UI sets this; server clamps). */
  concurrencyLimit?: number;
  name?: string;
};

export function rowsFromUploadBody(body: BatchUploadBody): {
  rows: BatchInputRow[];
  source: 'csv' | 'paste' | 'json';
  error?: string;
} {
  const parsed = parseUploadBody(body);
  return { ...parsed, rows: applyAudienceOverrides(parsed.rows, body.audienceOverrides) };
}

function parseUploadBody(body: BatchUploadBody): {
  rows: BatchInputRow[];
  source: 'csv' | 'paste' | 'json';
  error?: string;
} {
  if (typeof body.csv === 'string' && body.csv.trim()) {
    const parsed = rowsFromCsv(body.csv);
    return { rows: parsed.rows, source: 'csv', error: parsed.error };
  }
  if (typeof body.paste === 'string' && body.paste.trim()) {
    return { rows: rowsFromPaste(body.paste), source: 'paste' };
  }
  if (body.json !== undefined) {
    const parsed = rowsFromJson(body.json);
    return { rows: parsed.rows, source: 'json', error: parsed.error };
  }
  return { rows: [], source: 'paste', error: 'Send csv text, paste text, or json { urls: [] }' };
}

/** UI picks win over the file's Audience column; an empty string clears the file value ("infer"). */
export function applyAudienceOverrides(
  rows: BatchInputRow[],
  overrides: Record<string, string> | undefined,
): BatchInputRow[] {
  if (!overrides || typeof overrides !== 'object') return rows;
  return rows.map((r) => {
    const v = overrides[String(r.sourceRow)];
    if (v === undefined) return r;
    const s = String(v ?? '').trim();
    return { ...r, audience: s || undefined };
  });
}

export function rerunRowSet(body: BatchUploadBody): Set<number> {
  const set = new Set<number>();
  for (const n of body.rerunRows ?? []) {
    const v = Number(n);
    if (Number.isInteger(v) && v > 0) set.add(v);
  }
  return set;
}
