import { PIPELINE_STEPS } from './demo-payload';

/** Shown under URL field on Product tab (empty = hidden). */
export const TYPICAL_RUN_HINT = '';

const STEP_WEIGHT: Record<string, number> = {
  queue: 5,
  scrape: 15,
  vision: 45,
  copy: 12,
  qa: 13,
  shopify: 10,
};

export type RunTimingSummary = {
  durationMs: number;
  finishedAt: string;
};

export function formatElapsedMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/** Human label for a finished run (e.g. "4m 12s"). */
export function formatRunDurationLabel(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  if (totalSec < 60) return `${totalSec}s`;
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  if (m >= 60) {
    const h = Math.floor(m / 60);
    const remM = m % 60;
    return remM ? `${h}h ${remM}m` : `${h}h`;
  }
  return s ? `${m}m ${s}s` : `${m}m`;
}

export function formatRunFinishedLocal(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function buildRunTimingSummary(
  startedAtMs: number | null | undefined,
  fallbackElapsedMs = 0,
): RunTimingSummary | null {
  const finishedAt = new Date().toISOString();
  if (startedAtMs != null && startedAtMs > 0) {
    return { durationMs: Math.max(0, Date.now() - startedAtMs), finishedAt };
  }
  if (fallbackElapsedMs > 0) {
    return { durationMs: fallbackElapsedMs, finishedAt };
  }
  return null;
}

export function progressPercentFromDoneSteps(done: Set<string>, running: boolean): number {
  let pct = 0;
  for (const step of PIPELINE_STEPS) {
    if (done.has(step.id)) pct += STEP_WEIGHT[step.id] ?? 0;
  }
  if (running && pct < 8) pct = 8;
  if (!running && pct === 0) return 0;
  return Math.min(100, pct);
}

export type SheetProgressHint = {
  scrapeStatus?: string;
  qaStatus?: string;
  title?: string;
  productImageUrl?: string;
  generatedImageUrl?: string;
  shopifyProductUrl?: string;
  vendor?: string;
};

/** Shorten API poll hints for the sticky run bar (stable copy, less jargon). */
export function shortenRunStatusHint(message: string): string {
  let s = String(message || '').trim();
  if (!s) return s;
  s = s.replace(/\bn8n\b/gi, 'engine');
  if (/Scrape data not on the sheet yet/i.test(s)) {
    return 'Scrape data not on the sheet yet — still running.';
  }
  if (/Next sheet steps not written yet/i.test(s)) {
    return 'Next sheet steps not written yet — still running.';
  }
  if (/pre-RETRY|Sheet not updated yet/i.test(s)) {
    return 'Scrape data not on the sheet yet — still running.';
  }
  if (/matches values from when this Run started|Waiting for new sheet cells/i.test(s)) {
    return 'Waiting for sheet updates…';
  }
  if (/Row has portal lookups but Scrape Status is not written yet/i.test(s)) {
    return 'Lookups written — waiting for scrape…';
  }
  if (/No sheet row found for this URL/i.test(s)) {
    return 'No sheet row yet for this URL.';
  }
  if (/QA passed — finishing Shopify/i.test(s)) {
    return 'QA passed — publishing draft…';
  }
  return s.length > 120 ? `${s.slice(0, 117)}…` : s;
}

/** Plain-language stage line for the sticky run bar. */
export function stageMessageFromSheet(hint: SheetProgressHint | null | undefined): string {
  if (!hint) return 'Starting automation…';
  const shopify = String(hint.shopifyProductUrl || '').trim();
  if (shopify.startsWith('http')) return 'Publishing to Shopify…';
  const qa = String(hint.qaStatus || '').trim().toUpperCase();
  if (qa && (qa === 'PASS' || qa.startsWith('FAIL'))) return 'Quality check complete';
  const title = String(hint.title || '').trim();
  if (title) return 'Writing and checking listing copy…';
  const hasImage = Boolean(
    String(hint.generatedImageUrl || '').trim() || String(hint.productImageUrl || '').trim(),
  );
  if (hasImage) return 'Generating product images…';
  const scrape = String(hint.scrapeStatus || '').trim();
  if (scrape) return 'Reading competitor product page…';
  if (hint.vendor) return 'Preparing sheet row and lookups…';
  return 'Syncing with sheet — checking for updates';
}

/** Extra reassurance during long runs (sticky bar, second line). */
export function slowRunNudge(elapsedMs: number): string | null {
  if (elapsedMs >= 4 * 60 * 1000) {
    return 'Still running — you can leave this tab. Check History when the run finishes.';
  }
  if (elapsedMs >= 150 * 1000) {
    return 'Still working — QA and Shopify steps continue in the background.';
  }
  return null;
}
