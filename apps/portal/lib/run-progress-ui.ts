import { PIPELINE_STEPS } from './demo-payload';

/** Shown under URL field on Product tab (empty = hidden). */
export const TYPICAL_RUN_HINT = '';

/** How long each demo stage line stays on screen before rotating (readable for narrators). */
export const RUN_STAGE_READ_MS = 10_000;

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

export type RunStagePhase =
  | 'sync'
  | 'kms'
  | 'scrape'
  | 'vision'
  | 'vision_sides'
  | 'cloud'
  | 'copy'
  | 'qa_shopify'
  | 'qa_fail'
  | 'shopify';

/** Stable phase key from current sheet preview (used to reset the 10s rotation clock). */
export function runStagePhaseKey(hint: SheetProgressHint | null | undefined): RunStagePhase {
  if (!hint) return 'sync';

  const shopify = String(hint.shopifyProductUrl || '').trim();
  if (shopify.startsWith('http')) return 'shopify';

  const qa = String(hint.qaStatus || '').trim().toUpperCase();
  if (qa && qaIsFail(qa)) return 'qa_fail';
  if (qa && qaIsPass(qa)) return 'qa_shopify';

  if (String(hint.title || '').trim()) return 'copy';

  const front = hasUrl(hint.generatedFrontUrl) || hasUrl(hint.generatedImageUrl);
  const back = hasUrl(hint.generatedBackUrl);
  const material = hasUrl(hint.generatedMaterialUrl);
  if (front && back && material) return 'cloud';
  if (front && back) return 'cloud';
  if (front) return 'vision_sides';

  if (hasUrl(hint.productImageUrl)) return 'vision';
  if (String(hint.scrapeStatus || '').trim()) return 'scrape';
  if (hint.vendor) return 'kms';

  return 'sync';
}

function rotatingLine(lines: string[], timeInPhaseMs: number): string {
  if (lines.length === 0) return '';
  if (lines.length === 1) return lines[0];
  const i = Math.floor(Math.max(0, timeInPhaseMs) / RUN_STAGE_READ_MS) % lines.length;
  return lines[i];
}

const STAGE_MAIN_LINES: Record<RunStagePhase, string[]> = {
  sync: ['Starting your run…', 'Syncing with the sheet…', 'Connecting to the automation engine…'],
  kms: [
    'Preparing row from KMS lookups…',
    'Locking category, collection, and prompt…',
    'Portal presets written to the sheet…',
  ],
  scrape: [
    'Reading competitor product page…',
    'Pulling title, description, and images…',
    'Saving variant matrix to the sheet…',
  ],
  vision: [
    'Analysing photo and creating front view…',
    'Vision checks fabric, pattern, and colour…',
    'Building merchandising front image…',
  ],
  vision_sides: [
    'Creating side view and detail images…',
    'Front view done — generating side angle…',
    'Material / detail shot in progress…',
  ],
  cloud: [
    'Uploading images to cloud storage…',
    'Saving front, side, and material URLs…',
    'Sheet image columns updating…',
  ],
  copy: [
    'Writing listing and running quality check…',
    'Title and description from your preset…',
    'Paraphrase and accuracy gates running…',
  ],
  qa_shopify: [
    'Building Shopify draft and variants…',
    'QA passed — publishing draft…',
    'Variants and SEO fields next…',
  ],
  qa_fail: ['Quality check did not pass — no Shopify draft'],
  shopify: [
    'Attaching images and metadata on Shopify…',
    'Linking CDN images to the draft…',
    'Finishing product shell on Shopify…',
  ],
};

const STAGE_SUB_LINES: Record<RunStagePhase, string[]> = {
  sync: [
    'Category, collection, and prompt lock on before automation.',
    'Queue accepted — first sheet row sync is next.',
    'Typical full runs are about two to two-and-a-half minutes.',
  ],
  kms: [
    'KMS sets category, collection, and prompt ID on the sheet.',
    'Lookup tables match vendor and product type.',
    'Prompt ID is fixed before scrape starts.',
  ],
  scrape: [
    'Title, description, image link, and variant matrix from the source page.',
    'Scrape status column confirms the page read.',
    'Men / Women / Kids audience may be inferred from the page.',
  ],
  vision: [
    'Vision checks fabric and pattern, then builds front, side, and detail views.',
    'Reference image comes from the competitor listing.',
    'This phase is often the longest part of the run.',
  ],
  vision_sides: [
    'Front view done — generating side view for merchandising.',
    'Side and detail URLs land on separate sheet columns.',
    'Images upload to cloud storage when all views are ready.',
  ],
  cloud: [
    'Saving front, side, and material URLs to the sheet.',
    'Cloud links feed copy, QA, and Shopify image steps.',
    'Listing copy starts once URLs are stable.',
  ],
  copy: [
    'New title and description from your preset prompt.',
    'Checking paraphrase against the source (copyright gate).',
    'Scoring accuracy — needs 90+ to publish.',
  ],
  qa_shopify: [
    'QA passed — product shell, variants, and images are publishing next.',
    'Shopify draft appears even if this tab is in the background.',
    'Refresh the admin preview when the run completes.',
  ],
  qa_fail: [
    'Images may already be on the sheet. We stop before Shopify when QA fails.',
    'Use Check URLs, then RETRY — about two more minutes.',
    'FAIL_COPY is the paraphrase gate; low score is the accuracy gate.',
  ],
  shopify: [
    'Variants, SEO fields, and image links are applied to the draft.',
    'Taxonomy and tags sync from the sheet row.',
    'Run timer stops when the product shell is linked.',
  ],
};

/** Plain-language stage line for the sticky run bar (sheet phase + ~10s rotation). */
export function stageMessageFromSheet(
  hint: SheetProgressHint | null | undefined,
  timeInPhaseMs = 0,
): string {
  const phase = runStagePhaseKey(hint);
  return rotatingLine(STAGE_MAIN_LINES[phase], timeInPhaseMs);
}

/** Second line under the stage message — rotates on the same ~10s cadence per phase. */
export function stageSublineFromSheet(
  hint: SheetProgressHint | null | undefined,
  _elapsedMs = 0,
  timeInPhaseMs = 0,
): string | null {
  const phase = runStagePhaseKey(hint);
  const lines = STAGE_SUB_LINES[phase];
  if (!lines.length) return null;
  return rotatingLine(lines, timeInPhaseMs);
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