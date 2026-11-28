import { PIPELINE_STEPS } from './demo-payload';

export const TYPICAL_RUN_HINT = 'Typical run: 3–6 minutes. Image generation is often the longest step.';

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

/** Plain-language stage line for the sticky run bar. */
export function stageMessageFromSheet(hint: SheetProgressHint | null | undefined): string {
  if (!hint) return 'Starting processing engine…';
  const shopify = String(hint.shopifyProductUrl || '').trim();
  if (shopify.startsWith('http')) return 'Publishing Shopify draft…';
  const qa = String(hint.qaStatus || '').trim().toUpperCase();
  if (qa && (qa === 'PASS' || qa.startsWith('FAIL'))) return 'Listing quality check complete';
  const title = String(hint.title || '').trim();
  if (title) return 'Writing and checking listing copy…';
  const hasImage = Boolean(
    String(hint.generatedImageUrl || '').trim() || String(hint.productImageUrl || '').trim(),
  );
  if (hasImage) return 'Creating product images (this often takes 3–5 minutes)…';
  const scrape = String(hint.scrapeStatus || '').trim();
  if (scrape) return 'Reading competitor product page…';
  if (hint.vendor) return 'Preparing sheet row and lookups…';
  return 'Engine running — syncing sheet every few seconds…';
}

/** Extra reassurance after 2:30 and 6:00. */
export function slowRunNudge(elapsedMs: number): string | null {
  if (elapsedMs >= 6 * 60 * 1000) {
    return 'Taking longer than usual — you can leave this tab. Use Refresh sheet or History when the row updates.';
  }
  if (elapsedMs >= 150 * 1000) {
    return 'Still working — image generation often takes 3–5 minutes.';
  }
  return null;
}
