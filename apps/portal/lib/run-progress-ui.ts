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

export type RunOutcomeVariant = 'pass' | 'fail_copy' | 'fail_accuracy' | 'fail_other';

export type RunOutcomeSummary = {
  variant: RunOutcomeVariant;
  lead: string;
  detail: string;
  nextSteps: string[];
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
  generatedFrontUrl?: string;
  generatedBackUrl?: string;
  generatedMaterialUrl?: string;
  imageViewsStatus?: string;
  shopifyProductUrl?: string;
  vendor?: string;
};

function hasUrl(v: string | undefined): boolean {
  const u = String(v || '').trim();
  return u.startsWith('http');
}

function qaIsPass(qa: string): boolean {
  const q = qa.toUpperCase();
  return q === 'PASS' || q === 'PASS_NO_IMAGE';
}

function qaIsFail(qa: string): boolean {
  const q = qa.toUpperCase();
  if (!q) return false;
  if (qaIsPass(q)) return false;
  return q.startsWith('FAIL') || q === 'NEEDS_REVIEW';
}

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
    return 'Building Shopify draft…';
  }
  if (/Quality check failed/i.test(s)) {
    return 'Quality check did not pass — finishing run…';
  }
  return s.length > 120 ? `${s.slice(0, 117)}…` : s;
}

/** Plain-language stage line for the sticky run bar (driven by sheet columns). */
export function stageMessageFromSheet(hint: SheetProgressHint | null | undefined): string {
  if (!hint) return 'Starting your run…';

  const shopify = String(hint.shopifyProductUrl || '').trim();
  if (shopify.startsWith('http')) {
    return 'Attaching images and metadata on Shopify…';
  }

  const qa = String(hint.qaStatus || '').trim();
  const qaUpper = qa.toUpperCase();
  if (qa && qaIsPass(qaUpper)) {
    return 'Building Shopify draft and variants…';
  }
  if (qa && qaIsFail(qaUpper)) {
    return 'Quality check did not pass — no Shopify draft';
  }

  const title = String(hint.title || '').trim();
  if (title) {
    return 'Writing listing and running quality check…';
  }

  const front = hasUrl(hint.generatedFrontUrl) || hasUrl(hint.generatedImageUrl);
  const back = hasUrl(hint.generatedBackUrl);
  const material = hasUrl(hint.generatedMaterialUrl);

  if (front && back && material) {
    return 'Uploading images to cloud storage…';
  }
  if (front && back) {
    return 'Finishing detail view and cloud upload…';
  }
  if (front) {
    return 'Creating side view and detail images…';
  }

  const refImage = hasUrl(hint.productImageUrl);
  if (refImage) {
    return 'Analysing photo and creating front view…';
  }

  const scrape = String(hint.scrapeStatus || '').trim();
  if (scrape) return 'Reading competitor product page…';

  if (hint.vendor) return 'Preparing row from KMS lookups…';

  return 'Syncing with the sheet…';
}

/** Second line under the stage message — extra detail for demos (rotates during copy/QA). */
export function stageSublineFromSheet(
  hint: SheetProgressHint | null | undefined,
  elapsedMs = 0,
): string | null {
  if (!hint) return 'Category, collection, and prompt lock on before automation.';

  const shopify = String(hint.shopifyProductUrl || '').trim();
  if (shopify.startsWith('http')) {
    return 'Variants, SEO fields, and image links are applied to the draft.';
  }

  const qa = String(hint.qaStatus || '').trim().toUpperCase();
  if (qa && qaIsPass(qa)) {
    return 'QA passed — product shell, variants, and images are publishing next.';
  }
  if (qa && qaIsFail(qa)) {
    return 'Images may already be on the sheet. We stop before Shopify when QA fails.';
  }

  const title = String(hint.title || '').trim();
  if (title) {
    const bucket = Math.floor(elapsedMs / 18_000) % 3;
    if (bucket === 0) return 'New title and description from your preset prompt.';
    if (bucket === 1) return 'Checking paraphrase against the source (copyright gate).';
    return 'Scoring accuracy — needs 90+ to publish.';
  }

  const front = hasUrl(hint.generatedFrontUrl) || hasUrl(hint.generatedImageUrl);
  const back = hasUrl(hint.generatedBackUrl);
  if (front && !back) {
    return 'Front view done — generating side view for merchandising.';
  }
  if (front && back) {
    return 'Saving front, side, and material URLs to the sheet.';
  }
  if (hasUrl(hint.productImageUrl)) {
    return 'Vision checks fabric and pattern, then builds front, side, and detail views.';
  }

  const scrape = String(hint.scrapeStatus || '').trim();
  if (scrape) return 'Title, description, image link, and variant matrix from the source page.';

  if (hint.vendor) return 'KMS sets category, collection, and prompt ID on the sheet.';

  return null;
}

/** Post-run summary shown under the duration badge (Product tab). */
export function buildRunOutcomeSummary(input: {
  qaStatus?: string;
  aiScore?: string | number;
  shopifyProductUrl?: string;
}): RunOutcomeSummary | null {
  const qa = String(input.qaStatus || '').trim();
  if (!qa) return null;

  const score = Number(input.aiScore || 0);
  const scoreLabel = Number.isFinite(score) && score > 0 ? ` (score ${score})` : '';
  const shopify = String(input.shopifyProductUrl || '').trim();
  const qaUpper = qa.toUpperCase();

  if (qaIsPass(qaUpper)) {
    return {
      variant: 'pass',
      lead: `Quality check passed${scoreLabel}.`,
      detail:
        'Scrape, cloud image URLs, copy/QA, and Shopify draft steps completed. Typical full runs are about two to two-and-a-half minutes.',
      nextSteps: ['Refresh the Shopify preview to see the draft.'],
    };
  }

  const nextSteps = [
    'Check URLs on this row to refresh KMS prompts on the sheet.',
    'Retry this product (about two more minutes) or run another checked URL.',
  ];

  if (qaUpper.includes('COPY') || qaUpper === 'FAIL_COPY') {
    return {
      variant: 'fail_copy',
      lead: `Copy too close to the source${scoreLabel}. Publish stopped on purpose.`,
      detail:
        'This is our paraphrase and copyright gate — not a server crash. We tighten prompts from real brand URLs over time.',
      nextSteps,
    };
  }

  if (qaUpper.startsWith('FAIL') && score >= 80 && score < 90) {
    return {
      variant: 'fail_accuracy',
      lead: `Quality below 90${scoreLabel}. Listing needs more accurate product facts.`,
      detail:
        'Paraphrase may be OK, but fabric, type, or colour must match the scrape. Adjust mapping or prompts, then retry.',
      nextSteps,
    };
  }

  return {
    variant: 'fail_other',
    lead: `Quality check did not pass${scoreLabel}. No Shopify draft.`,
    detail: 'Review QA status and issues on the Result tab or in Quality export.',
    nextSteps,
  };
}

/** Extra reassurance during long runs (sticky bar, fallback when no subline). */
export function slowRunNudge(elapsedMs: number): string | null {
  if (elapsedMs >= 4 * 60 * 1000) {
    return 'Still running — you can leave this tab. Check History when the run finishes.';
  }
  if (elapsedMs >= 150 * 1000) {
    return 'Still working — copy, QA, and Shopify steps continue in the background.';
  }
  return null;
}