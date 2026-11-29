import {
  detectGenderFromUrl,
  detectUnisexFromUrl,
  parseRunAudience,
  type RunAudience,
} from './audience-gender';
import type { ProductPeek } from './product-peek-types';

/** Hard cap per upload — reject, never truncate (docs/BATCH-UPLOAD-AND-MULTI-TENANT-PLAN.md §2). */
export const BATCH_MAX_URLS = 30;

/** Quick-test paste on the Batch tab (docs/BATCH-QUICK-TEST.md). */
export const BATCH_QUICK_MAX = 5;

const PASTE_URL_RE = /https?:\/\/[^\s,;\t]+/gi;

export type NormalizePasteResult = {
  text: string;
  /** Non-empty URL lines after dedupe (may exceed max before trim). */
  found: number;
  deduped: number;
  trimmed: number;
};

/**
 * Turn messy paste (multiple URLs per line, spaces, Excel cells) into one URL per line.
 * Optional audience suffix is taken from the first `,` / tab after each URL on that fragment.
 */
export function normalizePasteUrls(text: string, maxUrls = BATCH_QUICK_MAX): NormalizePasteResult {
  const entries: { url: string; audience?: string }[] = [];
  const seenNorm = new Set<string>();
  let rawUrlCount = 0;

  function pushUrl(rawUrl: string, audience?: string) {
    rawUrlCount += 1;
    const url = rawUrl.trim();
    if (!url) return;
    const { normalized, error } = normalizeBatchUrl(url);
    if (error || !normalized) {
      entries.push({ url, audience: audience?.trim() || undefined });
      return;
    }
    if (seenNorm.has(normalized)) return;
    seenNorm.add(normalized);
    entries.push({ url, audience: audience?.trim() || undefined });
  }

  const raw = String(text ?? '');
  for (const line of raw.split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    const matches = [...t.matchAll(PASTE_URL_RE)];
    if (matches.length === 0) continue;
    for (let i = 0; i < matches.length; i++) {
      const m = matches[i];
      const url = m[0];
      const afterUrl = t.slice(m.index! + url.length);
      const aud =
        i === 0 && /^[,\t;]/.test(afterUrl)
          ? afterUrl.replace(/^[,\t;]\s*/, '').split(/[,\t;]/)[0]?.trim()
          : undefined;
      pushUrl(url, aud);
    }
  }

  const found = entries.length;
  const kept = entries.slice(0, maxUrls);
  const trimmed = Math.max(0, found - kept.length);
  const lines = kept.map((e) => (e.audience ? `${e.url}, ${e.audience}` : e.url));
  return {
    text: lines.join('\n'),
    found,
    deduped: Math.max(0, rawUrlCount - found),
    trimmed,
  };
}

/** How many competitor URLs may be submitted for this batch request. */
export function batchMaxUrlsForRequest(mode: 'quick' | 'full' | undefined, source: 'csv' | 'paste' | 'json'): number {
  if (mode === 'quick' || (mode !== 'full' && source === 'paste')) return BATCH_QUICK_MAX;
  return BATCH_MAX_URLS;
}

/** Env fallback when the client does not send `concurrencyLimit` (quick paste). */
export function quickBatchConcurrencyLimit(): number {
  const raw = process.env.BATCH_QUICK_CONCURRENCY?.trim();
  const n = raw ? Number(raw) : BATCH_QUICK_MAX;
  if (!Number.isFinite(n)) return BATCH_QUICK_MAX;
  return Math.min(BATCH_QUICK_MAX, Math.max(1, Math.floor(n)));
}

/** Env fallback when the client does not send `concurrencyLimit` (CSV / full). */
export function fullBatchConcurrencyLimit(): number {
  const raw = process.env.BATCH_CSV_CONCURRENCY?.trim();
  const n = raw ? Number(raw) : 1;
  if (!Number.isFinite(n)) return 1;
  return Math.min(BATCH_MAX_URLS, Math.max(1, Math.floor(n)));
}

export type BatchConcurrencyMode = 'quick' | 'full';

/**
 * Clamp operator choice + env fallback. Never above URL count (5 URLs + 4 slots → 4 cap).
 */
export function resolveBatchConcurrencyLimit(
  requested: number | undefined,
  opts: { mode: BatchConcurrencyMode; willRun: number },
): number {
  const cap = opts.mode === 'quick' ? BATCH_QUICK_MAX : BATCH_MAX_URLS;
  const fallback = opts.mode === 'quick' ? quickBatchConcurrencyLimit() : fullBatchConcurrencyLimit();
  const n = requested !== undefined ? Number(requested) : fallback;
  if (!Number.isFinite(n)) return Math.min(fallback, cap, Math.max(1, opts.willRun));
  const slotCeiling = opts.willRun > 0 ? Math.min(cap, opts.willRun) : cap;
  return Math.min(slotCeiling, Math.max(1, Math.floor(n)));
}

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
  | 'blocked_host'
  /** URL has no /men/ /women/ /kids/ and the page peek could not settle it — pick an audience. */
  | 'needs_audience';

export type BatchValidatedRow = {
  sourceRow: number;
  url: string;
  normalizedUrl: string;
  status: BatchRowStatus;
  /** Present when status is `duplicate` — source row of the first occurrence. */
  duplicateOfRow?: number;
  reason?: string;
  audienceOverride: RunAudience | null;
  audienceRaw?: string;
  titleHint?: string;
  /** Run this row when the batch starts (false for skipped/invalid; `already_done` defaults to false). */
  willRun: boolean;
  /** Last known outcome for `already_done` rows. */
  lastRun?: { qaStatus: string; shopifyProductUrl: string; at: string };
  /** Portal peek (set by the validate/save routes after the pure pass). */
  peek?: ProductPeek;
  /** Audience the run will use: override → URL → confident page guess → null. */
  audienceResolved?: RunAudience | null;
  audienceSource?: 'manual' | 'url' | 'text' | 'none';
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
    needsAudience: number;
  };
  maxUrls: number;
  /** True when the routes attached page peeks (false = pure validation only). */
  peeked?: boolean;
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
    const audienceOverride = r.audience ? parseRunAudience(r.audience) : null;
    const base = {
      sourceRow: r.sourceRow,
      url: r.url.trim(),
      normalizedUrl: normalized,
      audienceOverride,
      audienceRaw: r.audience,
      titleHint: r.titleHint,
    };
    if (r.audience && !audienceOverride) {
      warnings.push(`Row ${r.sourceRow}: audience "${r.audience}" not recognised (use men / women / kids / unisex) — will infer instead.`);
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
  if (alreadyRunning > 0) {
    warnings.push(
      `${alreadyRunning} URL${alreadyRunning === 1 ? '' : 's'} already running — skipped (wait for n8n, or click Recheck if the sheet already shows QA FAIL / DONE).`,
    );
  }
  if (alreadyDone > 0) {
    warnings.push(
      `${alreadyDone} URL${alreadyDone === 1 ? '' : 's'} finished earlier — skipped unless you tick Re-run.`,
    );
  }
  if (blockingErrors.length === 0 && willRun === 0 && alreadyRunning === submitted && submitted > 0) {
    blockingErrors.push(
      'Nothing to run — every URL still has an open job in Postgres. This is not a duplicate-paste issue. Wait for n8n to finish, then Recheck.',
    );
  } else if (blockingErrors.length === 0 && willRun === 0) {
    blockingErrors.push('Nothing to run — every row is invalid, duplicate, already running, or already done.');
  }

  return {
    ok: blockingErrors.length === 0,
    blockingErrors,
    warnings,
    rows,
    counts: { submitted, willRun, duplicates, invalid, alreadyRunning, alreadyDone, needsAudience: 0 },
    maxUrls,
  };
}

/** Rows worth peeking: they may run now (`ok`) or after a Re-run tick (`already_done`). */
export function rowsToPeek(report: BatchValidationReport): BatchValidatedRow[] {
  return report.rows.filter((r) => r.status === 'ok' || r.status === 'already_done' || r.status === 'needs_audience');
}

/**
 * Second pure pass: attach peeks, resolve each row's audience, and demote runnable rows whose
 * audience is still unknown to `needs_audience` (skipped, not blocking — the rest of the batch runs).
 */
export function applyPeeksToReport(
  report: BatchValidationReport,
  peeks: Map<number, ProductPeek> | Record<number, ProductPeek>,
): BatchValidationReport {
  const get = (row: number) => (peeks instanceof Map ? peeks.get(row) : peeks[row]);
  let needsAudience = 0;
  let unclear = 0;
  let guessed = 0;
  const rows = report.rows.map((r): BatchValidatedRow => {
    const peek = get(r.sourceRow);
    if (!peek) return r;
    const a = peek.audience;
    const rowUrl = r.normalizedUrl || r.url;
    const fromUrl = detectGenderFromUrl(rowUrl);
    // URL path (e.g. /kids-infant/, /women-dresses/) wins over a low-confidence page guess (60% < 70).
    const resolved: RunAudience | null =
      r.audienceOverride ?? fromUrl ?? (a.confident ? a.gender : null);
    const source: BatchValidatedRow['audienceSource'] = r.audienceOverride
      ? 'manual'
      : !resolved
        ? 'none'
        : fromUrl === resolved
          ? 'url'
          : 'text';
    if (source === 'text') guessed += 1;
    const next: BatchValidatedRow = { ...r, peek, audienceResolved: resolved, audienceSource: source };
    if (!resolved && (r.status === 'ok' || r.status === 'needs_audience')) {
      needsAudience += 1;
      const hint = detectUnisexFromUrl(rowUrl)
        ? 'unisex URL — pick Men, Women, or Unisex (store tags often list both)'
        : a.gender
          ? `best guess ${a.gender} ${a.confidence}%`
          : peek.ok
            ? 'no audience words on the page'
            : `page not readable: ${peek.error ?? 'fetch failed'}`;
      return {
        ...next,
        status: 'needs_audience',
        willRun: false,
        reason: `Audience unclear (${hint}) — pick Men / Women / Kids / Unisex in the Audience column`,
      };
    }
    if (!resolved && r.status === 'already_done' && r.willRun) {
      unclear += 1;
      return {
        ...next,
        willRun: false,
        reason: 'Re-run requested but audience unclear — pick Men / Women / Kids / Unisex first',
      };
    }
    if (r.status === 'needs_audience' && resolved) {
      return { ...next, status: 'ok', willRun: true, reason: undefined };
    }
    return next;
  });

  const willRun = rows.filter((r) => r.willRun).length;
  const warnings = report.warnings.filter((w) => !/^\d+ URL.* audience/.test(w) && !/^Audience guessed/.test(w));
  const blockingErrors = report.blockingErrors.filter((e) => !e.startsWith('Nothing to run'));
  if (needsAudience + unclear > 0) {
    const n = needsAudience + unclear;
    warnings.push(`${n} URL${n === 1 ? '' : 's'} need an audience — skipped until you pick Men / Women / Kids / Unisex.`);
  }
  if (guessed > 0) {
    warnings.push(`Audience guessed from the page title for ${guessed} URL${guessed === 1 ? '' : 's'} — check the Audience column, override if wrong.`);
  }
  if (blockingErrors.length === 0 && willRun === 0) {
    const { invalid, alreadyRunning, submitted, duplicates } = report.counts;
    const actionable = submitted - duplicates;
    const onlyNeedsAudiencePick =
      needsAudience > 0 &&
      invalid === 0 &&
      alreadyRunning === 0 &&
      needsAudience + unclear === actionable;
    blockingErrors.push(
      onlyNeedsAudiencePick
        ? `Nothing to run yet — ${needsAudience} row${needsAudience === 1 ? '' : 's'} need an audience pick. Choose Men / Women / Kids / Unisex in the Audience column, then click Check URLs again.`
        : 'Nothing to run — every row is invalid, duplicate, already running, already done, or needs an audience.',
    );
  }
  return {
    ...report,
    ok: blockingErrors.length === 0,
    blockingErrors,
    warnings,
    rows,
    counts: { ...report.counts, willRun, needsAudience },
    peeked: true,
  };
}

export function batchTemplateCsv() {
  return `${BATCH_TEMPLATE_HEADERS.join(',')}\r\n`;
}
