import { parseAudienceGender, type AudienceGender } from './audience-gender';

/** Hard cap per upload — reject, never truncate (docs/BATCH-UPLOAD-AND-MULTI-TENANT-PLAN.md §2). */
export const BATCH_MAX_URLS = 30;

export const BATCH_TEMPLATE_HEADERS = [
  'Product URL',
  'Audience (optional)',
  'Title hint (optional)',
  'Notes (optional)',
] as const;

export type BatchInputRow = {
  /** 1-based row number in the user's file / paste (header = row 1 for CSV). */
  sourceRow: number;
  url: string;
  audience?: string;
  titleHint?: string;
};

export type BatchRowStatus =
  | 'ok'
  | 'invalid_url'
  | 'duplicate'
  | 'already_running'
  | 'already_done'
  | 'blocked_host';

export type BatchValidatedRow = {
  sourceRow: number;
  url: string;
  normalizedUrl: string;
  status: BatchRowStatus;
  /** Present when status is `duplicate` — source row of the first occurrence. */
  duplicateOfRow?: number;
  reason?: string;
  audienceOverride: AudienceGender | null;
  audienceRaw?: string;
  titleHint?: string;
  /** Run this row when the batch starts (false for skipped/invalid; `already_done` defaults to false). */
  willRun: boolean;
  /** Last known outcome for `already_done` rows. */
  lastRun?: { qaStatus: string; shopifyProductUrl: string; at: string };
};

export type BatchValidationReport = {
  ok: boolean;
  /** Blocking problems — nothing may run. */
  blockingErrors: string[];
  warnings: string[];
  rows: BatchValidatedRow[];
  counts: {
    submitted: number;
    willRun: number;
    duplicates: number;
    invalid: number;
    alreadyRunning: number;
    alreadyDone: number;
  };
  maxUrls: number;
};

export type LiveUrlLookup = {
  /** Normalized URLs that currently have a queued/running job or batch item (this tenant). */
  running: Set<string>;
  /** Normalized URL → last finished outcome. */
  done: Map<string, { qaStatus: string; shopifyProductUrl: string; at: string }>;
};

const BLOCKED_HOST_PATTERNS = [/^localhost$/i, /^127\./, /\.myshopify\.com$/i, /^admin\.shopify\.com$/i];

function stripTrackingParams(u: URL) {
  const drop: string[] = [];
  u.searchParams.forEach((_v, k) => {
    const key = k.toLowerCase();
    if (key.startsWith('utm_') || ['fbclid', 'gclid', 'mc_cid', 'mc_eid', 'ref', '_pos', '_sid', '_ss'].includes(key)) {
      drop.push(k);
    }
  });
  for (const k of drop) u.searchParams.delete(k);
}

/** Batch-grade normalization: lowercase host, strip tracking params, keep `?variant=` etc. */
export function normalizeBatchUrl(raw: string): { normalized: string; error?: string } {
  const trimmed = String(raw ?? '').trim().replace(/^=/, '');
  if (!trimmed) return { normalized: '', error: 'Empty URL' };
  if (!/^https?:\/\//i.test(trimmed)) {
    return { normalized: trimmed, error: 'URL must start with http:// or https://' };
  }
  try {
    const u = new URL(trimmed);
    u.hostname = u.hostname.toLowerCase();
    u.hash = '';
    stripTrackingParams(u);
    // Same shape as sheet-to-product.normalizeProductUrl (kept inline: this module is also used client-side).
    return { normalized: u.href.replace(/\/$/, '') };
  } catch {
    return { normalized: trimmed, error: 'URL could not be parsed' };
  }
}

function hostBlocked(normalized: string) {
  try {
    const host = new URL(normalized).hostname;
    return BLOCKED_HOST_PATTERNS.some((re) => re.test(host));
  } catch {
    return false;
  }
}

/** Minimal RFC-4180 CSV parser (quotes, escaped quotes, CRLF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

function headerIndex(headers: string[], name: string) {
  const want = name.toLowerCase().replace(/\s*\(optional\)\s*$/, '').trim();
  return headers.findIndex((h) => h.toLowerCase().replace(/\s*\(optional\)\s*$/, '').trim() === want);
}

/** CSV → rows. Header row required; columns matched by name (position does not matter). */
export function rowsFromCsv(text: string): { rows: BatchInputRow[]; error?: string } {
  const grid = parseCsv(text);
  if (grid.length === 0) return { rows: [], error: 'CSV is empty' };
  const headers = grid[0].map((h) => h.trim());
  const urlIdx = headerIndex(headers, 'Product URL');
  if (urlIdx < 0) {
    return {
      rows: [],
      error: `CSV must have a "Product URL" header column (download the template). Found: ${headers.join(', ') || '(none)'}`,
    };
  }
  const audIdx = headerIndex(headers, 'Audience');
  const hintIdx = headerIndex(headers, 'Title hint');
  const rows: BatchInputRow[] = [];
  for (let i = 1; i < grid.length; i++) {
    const r = grid[i];
    const url = String(r[urlIdx] ?? '').trim();
    if (!url) continue;
    rows.push({
      sourceRow: i + 1,
      url,
      audience: audIdx >= 0 ? String(r[audIdx] ?? '').trim() || undefined : undefined,
      titleHint: hintIdx >= 0 ? String(r[hintIdx] ?? '').trim() || undefined : undefined,
    });
  }
  return { rows };
}

/** Paste box: one URL per line (optional `, audience` after the URL). */
export function rowsFromPaste(text: string): BatchInputRow[] {
  const rows: BatchInputRow[] = [];
  const lines = String(text ?? '').split(/\r?\n/);
  lines.forEach((line, i) => {
    const t = line.trim();
    if (!t) return;
    const [url, audience] = t.split(/[,\t;]\s*/);
    rows.push({ sourceRow: i + 1, url: url.trim(), audience: audience?.trim() || undefined });
  });
  return rows;
}

/** JSON `{ "urls": ["…"] }` or `{ "rows": [{ "url", "audience?", "titleHint?" }] }`. Same 30 cap. */
export function rowsFromJson(payload: unknown): { rows: BatchInputRow[]; error?: string } {
  if (!payload || typeof payload !== 'object') return { rows: [], error: 'JSON must be an object' };
  const obj = payload as { urls?: unknown; rows?: unknown };
  if (Array.isArray(obj.urls)) {
    return {
      rows: obj.urls.map((u, i) => ({ sourceRow: i + 1, url: String(u ?? '').trim() })).filter((r) => r.url),
    };
  }
  if (Array.isArray(obj.rows)) {
    return {
      rows: obj.rows
        .map((r, i) => {
          const o = (r ?? {}) as { url?: unknown; audience?: unknown; titleHint?: unknown };
          return {
            sourceRow: i + 1,
            url: String(o.url ?? '').trim(),
            audience: o.audience ? String(o.audience).trim() : undefined,
            titleHint: o.titleHint ? String(o.titleHint).trim() : undefined,
          };
        })
        .filter((r) => r.url),
    };
  }
  return { rows: [], error: 'JSON needs "urls": [...] or "rows": [{ "url": ... }]' };
}

/**
 * The single gate every input path goes through. Pure — DB facts arrive via `live`.
 * Order of checks per row: invalid → blocked host → duplicate → already_running → already_done → ok.
 */
export function validateBatchRows(
  input: BatchInputRow[],
  live: LiveUrlLookup,
  opts?: { maxUrls?: number; rerunRows?: Set<number> },
): BatchValidationReport {
  const maxUrls = opts?.maxUrls ?? BATCH_MAX_URLS;
  const blockingErrors: string[] = [];
  const warnings: string[] = [];
  const submitted = input.length;

  if (submitted === 0) {
    blockingErrors.push('No URLs found. Add at least one product URL.');
  }
  if (submitted > maxUrls) {
    blockingErrors.push(
      `Batch limit is ${maxUrls} URLs — you uploaded ${submitted}. Remove ${submitted - maxUrls} and upload again (we never trim the list for you).`,
    );
  }

  const firstSeen = new Map<string, number>();
  const rows: BatchValidatedRow[] = [];
  let duplicates = 0;
  let invalid = 0;
  let alreadyRunning = 0;
  let alreadyDone = 0;

  for (const r of input) {
    const { normalized, error } = normalizeBatchUrl(r.url);
    const audienceOverride = r.audience ? parseAudienceGender(r.audience) : null;
    const base = {
      sourceRow: r.sourceRow,
      url: r.url.trim(),
      normalizedUrl: normalized,
      audienceOverride,
      audienceRaw: r.audience,
      titleHint: r.titleHint,
    };
    if (r.audience && !audienceOverride) {
      warnings.push(`Row ${r.sourceRow}: audience "${r.audience}" not recognised (use men / women / kids) — will infer instead.`);
    }

    if (error) {
      invalid += 1;
      rows.push({ ...base, status: 'invalid_url', reason: error, willRun: false });
      continue;
    }
    if (hostBlocked(normalized)) {
      invalid += 1;
      rows.push({ ...base, status: 'blocked_host', reason: 'Not a competitor product page (own store / local host)', willRun: false });
      continue;
    }
    const seenAt = firstSeen.get(normalized);
    if (seenAt !== undefined) {
      duplicates += 1;
      rows.push({
        ...base,
        status: 'duplicate',
        duplicateOfRow: seenAt,
        reason: `Same URL as row ${seenAt} — only the first copy runs`,
        willRun: false,
      });
      continue;
    }
    firstSeen.set(normalized, r.sourceRow);

    if (live.running.has(normalized)) {
      alreadyRunning += 1;
      rows.push({
        ...base,
        status: 'already_running',
        reason: 'This URL is already queued or running — wait for it to finish, then re-add',
        willRun: false,
      });
      continue;
    }
    const done = live.done.get(normalized);
    if (done) {
      alreadyDone += 1;
      const rerun = opts?.rerunRows?.has(r.sourceRow) ?? false;
      rows.push({
        ...base,
        status: 'already_done',
        reason: rerun ? 'Re-run requested (RETRY)' : 'Already finished earlier — tick to re-run (costs AI + image credits)',
        willRun: rerun,
        lastRun: done,
      });
      continue;
    }
    rows.push({ ...base, status: 'ok', willRun: true });
  }

  const willRun = rows.filter((r) => r.willRun).length;
  if (duplicates > 0) warnings.push(`${duplicates} duplicate URL${duplicates === 1 ? '' : 's'} removed — first copy kept.`);
  if (alreadyRunning > 0) warnings.push(`${alreadyRunning} URL${alreadyRunning === 1 ? '' : 's'} already running — skipped.`);
  if (alreadyDone > 0) warnings.push(`${alreadyDone} URL${alreadyDone === 1 ? '' : 's'} finished earlier — skipped unless you tick Re-run.`);
  if (blockingErrors.length === 0 && willRun === 0) {
    blockingErrors.push('Nothing to run — every row is invalid, duplicate, already running, or already done.');
  }

  return {
    ok: blockingErrors.length === 0,
    blockingErrors,
    warnings,
    rows,
    counts: { submitted, willRun, duplicates, invalid, alreadyRunning, alreadyDone },
    maxUrls,
  };
}

export function batchTemplateCsv() {
  return `${BATCH_TEMPLATE_HEADERS.join(',')}\r\n`;
}
