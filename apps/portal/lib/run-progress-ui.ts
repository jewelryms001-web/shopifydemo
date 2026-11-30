import { PIPELINE_STEPS } from './demo-payload';

/** Shown under URL field on Product tab (empty = hidden). */
export const TYPICAL_RUN_HINT = '';

/** Demo hold per image-pipeline step while the sheet is still on front (keeps narration moving ~12s each). */
export const RUN_STAGE_READ_MS = 12_000;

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

export type RunOutcomeVariant =
  | 'pass'
  | 'fail_copy'
  | 'fail_accuracy'
  | 'fail_blocked_image'
  | 'fail_other';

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
  return q.startsWith('FAIL') || q.startsWith('BLOCKED') || q === 'NEEDS_REVIEW';
}

function scrapeStatusBlocked(scrape: string): boolean {
  const s = scrape.toUpperCase();
  return (
    s === 'SCRAPED_NO_IMAGE' ||
    s === 'NEEDS_BROWSER' ||
    s === 'BLOCKED' ||
    s === 'BLOCKED_NO_IMAGE'
  );
}

/** Sheet preview shows scrape/QA blocked before images exist. */
export function isSheetPreviewScrapeBlocked(hint: SheetProgressHint | null | undefined): boolean {
  if (!hint) return false;
  const qa = String(hint.qaStatus || '').trim().toUpperCase();
  if (qa.startsWith('BLOCKED')) return true;
  const scrape = String(hint.scrapeStatus || '').trim();
  if (!scrapeStatusBlocked(scrape)) return false;
  return !hasUrl(hint.productImageUrl);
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
  | 'scrape_blocked'
  | 'vision_gen_front'
  | 'vision_gen_side'
  | 'vision_material_crop'
  | 'cdn_host'
  | 'copy'
  | 'qa_shopify'
  | 'qa_fail'
  | 'shopify';

function hasGeneratedFront(hint: SheetProgressHint): boolean {
  return hasUrl(hint.generatedFrontUrl) || hasUrl(hint.generatedImageUrl);
}

function imageViewsStatusUpper(hint: SheetProgressHint): string {
  return String(hint.imageViewsStatus || '').trim().toUpperCase();
}

/**
 * Image views + CDN URLs are done on the row. Listing Title may land early — do not
 * switch to copy/QA messaging until this is true.
 */
export function imagePipelineComplete(hint: SheetProgressHint): boolean {
  const status = imageViewsStatusUpper(hint);
  if (status === 'READY' || status === 'MOCK') return true;
  if (status === 'PHOTOROOM_FRONT' && hasGeneratedFront(hint)) return true;
  if (status === 'FAILED') return true;

  const front = hasGeneratedFront(hint);
  const back = hasUrl(hint.generatedBackUrl);
  const material = hasUrl(hint.generatedMaterialUrl);
  if (!front) return false;

  if (front && back && material) return true;
  if (front && back && (status === 'READY' || status === 'PHOTOROOM_FRONT')) return true;

  if (status === 'PENDING' || status === 'PARTIAL') return false;
  if (!back) return false;

  return false;
}

/** Stable phase from sheet columns only (no time-based rotation). */
export function runStagePhaseKey(hint: SheetProgressHint | null | undefined): RunStagePhase {
  if (!hint) return 'sync';

  const shopify = String(hint.shopifyProductUrl || '').trim();
  if (shopify.startsWith('http')) return 'shopify';

  const qa = String(hint.qaStatus || '').trim().toUpperCase();
  if (qa && qaIsFail(qa)) return 'qa_fail';
  if (qa && qaIsPass(qa)) return 'qa_shopify';

  if (isSheetPreviewScrapeBlocked(hint)) return 'scrape_blocked';

  const front = hasGeneratedFront(hint);
  const back = hasUrl(hint.generatedBackUrl);
  const material = hasUrl(hint.generatedMaterialUrl);
  const imagesDone = imagePipelineComplete(hint);
  const listingTitle = String(hint.title || '').trim();

  if (!imagesDone) {
    if (front && back && !material) return 'vision_material_crop';
    if (front && back) return 'cdn_host';
    if (front) return 'vision_gen_side';
    if (hasUrl(hint.productImageUrl)) return 'vision_gen_front';
    if (String(hint.scrapeStatus || '').trim()) return 'scrape';
    if (hint.vendor) return 'kms';
    return 'sync';
  }

  if (listingTitle && !qa) return 'copy';
  if (listingTitle) return 'copy';

  if (front) return 'cdn_host';

  if (String(hint.scrapeStatus || '').trim()) return 'scrape';
  if (hint.vendor) return 'kms';

  return 'sync';
}

const STAGE_MAIN: Record<RunStagePhase, string> = {
  sync: 'Syncing with the sheet…',
  kms: 'Preparing row from KMS lookups…',
  scrape: 'Reading competitor product page…',
  scrape_blocked: 'Scrape blocked — no product image…',
  vision_gen_front: 'Generating front product image…',
  vision_gen_side: 'Generating side view image…',
  vision_material_crop: 'Cropping fabric close-up from competitor photo…',
  cdn_host: 'Hosting images on CDN and saving URLs…',
  copy: 'Writing listing copy and running quality check…',
  qa_shopify: 'Building Shopify draft and variants…',
  qa_fail: 'Quality check did not pass — no Shopify draft',
  shopify: 'Publishing CDN images and metadata on Shopify…',
};

const STAGE_SUB: Record<RunStagePhase, string> = {
  sync: 'Category, collection, and prompt lock on before automation.',
  kms: 'KMS sets category, collection, and prompt on the sheet.',
  scrape: 'Source title, description, image link, and variant matrix.',
  scrape_blocked:
    'Bot protection (e.g. Saks). Paste a direct image URL, turn on Force browser, or RETRY.',
  vision_gen_front: 'Vision model uses the scraped reference photo — often the longest step.',
  vision_gen_side: 'Side mannequin view — matches what you will see under Side in the preview.',
  vision_material_crop:
    'Center crop of the scrape photo for weave and colour — not the full PDP image.',
  cdn_host: 'Front, side, and material CDN links land on the row for copy and Shopify.',
  copy: 'Preset writes Title on the row; paraphrase and 90+ accuracy gate run after images.',
  qa_shopify: 'QA passed — product shell, variants, and images publish next.',
  qa_fail: 'Images may exist; we stop before Shopify. Check URLs → RETRY.',
  shopify: 'Variants, SEO, and hosted image URLs attach to the draft.',
};

export type RunStageDisplay = {
  main: string;
  sub: string;
  /** 0 = Front, 1 = Side, 2 = Material — aligns Shopify admin preview tabs. */
  previewView: 0 | 1 | 2;
};

const IMAGE_PIPELINE_DEMO: RunStageDisplay[] = [
  {
    main: STAGE_MAIN.vision_gen_front,
    sub: STAGE_SUB.vision_gen_front,
    previewView: 0,
  },
  {
    main: STAGE_MAIN.vision_gen_side,
    sub: STAGE_SUB.vision_gen_side,
    previewView: 1,
  },
  {
    main: STAGE_MAIN.vision_material_crop,
    sub: STAGE_SUB.vision_material_crop,
    previewView: 2,
  },
  {
    main: STAGE_MAIN.cdn_host,
    sub: STAGE_SUB.cdn_host,
    previewView: 0,
  },
];

function previewViewForPhase(phase: RunStagePhase): 0 | 1 | 2 {
  if (phase === 'vision_gen_side') return 1;
  if (phase === 'vision_material_crop') return 2;
  if (phase === 'cdn_host' || phase === 'shopify') return 0;
  return 0;
}

function imagePipelineDemoStep(timeInImagePipelineMs: number, minStep = 0): RunStageDisplay {
  const idx = Math.min(
    Math.max(minStep, Math.floor(Math.max(0, timeInImagePipelineMs) / RUN_STAGE_READ_MS)),
    IMAGE_PIPELINE_DEMO.length - 1,
  );
  return IMAGE_PIPELINE_DEMO[idx];
}

/** Sticky bar + preview alignment (sheet truth when URLs exist; time pacing during long front gen). */
export function runStageDisplayFromSheet(
  hint: SheetProgressHint | null | undefined,
  timeInImagePipelineMs = 0,
): RunStageDisplay {
  if (!hint) {
    return {
      main: STAGE_MAIN.sync,
      sub: STAGE_SUB.sync,
      previewView: 0,
    };
  }

  const phase = runStagePhaseKey(hint);

  if (!imagePipelineComplete(hint) && !isSheetPreviewScrapeBlocked(hint)) {
    const front = hasGeneratedFront(hint);
    const back = hasUrl(hint.generatedBackUrl);
    const material = hasUrl(hint.generatedMaterialUrl);

    if (hint && !front && hasUrl(hint.productImageUrl)) {
      return imagePipelineDemoStep(timeInImagePipelineMs, 0);
    }
    if (front && !back) {
      return {
        main: STAGE_MAIN.vision_gen_side,
        sub: STAGE_SUB.vision_gen_side,
        previewView: 1,
      };
    }
    if (front && back && !material) {
      return {
        main: STAGE_MAIN.vision_material_crop,
        sub: STAGE_SUB.vision_material_crop,
        previewView: 2,
      };
    }
    if (front && back && material) {
      return {
        main: STAGE_MAIN.cdn_host,
        sub: STAGE_SUB.cdn_host,
        previewView: 0,
      };
    }
  }

  return {
    main: STAGE_MAIN[phase],
    sub: STAGE_SUB[phase] ?? '',
    previewView: previewViewForPhase(phase),
  };
}

/** Plain-language stage line for the sticky run bar. */
export function stageMessageFromSheet(
  hint: SheetProgressHint | null | undefined,
  timeInImagePipelineMs = 0,
): string {
  return runStageDisplayFromSheet(hint, timeInImagePipelineMs).main;
}

/** Second line under the stage message. */
export function stageSublineFromSheet(
  hint: SheetProgressHint | null | undefined,
  _elapsedMs = 0,
  timeInImagePipelineMs = 0,
): string | null {
  const sub = runStageDisplayFromSheet(hint, timeInImagePipelineMs).sub;
  return sub || null;
}

/** Shopify preview tab index aligned with the current run stage. */
export function previewViewIndexFromSheet(
  hint: SheetProgressHint | null | undefined,
  timeInImagePipelineMs = 0,
): 0 | 1 | 2 {
  return runStageDisplayFromSheet(hint, timeInImagePipelineMs).previewView;
}

/** Post-run summary shown under the duration badge (Product tab). */
export function buildRunOutcomeSummary(input: {
  qaStatus?: string;
  aiScore?: string | number;
  shopifyProductUrl?: string;
  scrapeStatus?: string;
  qaIssues?: string;
}): RunOutcomeSummary | null {
  const qa = String(input.qaStatus || '').trim();
  const scrape = String(input.scrapeStatus || '').trim();
  const qaUpper = qa.toUpperCase();

  const blockedNoImage =
    qaUpper.startsWith('BLOCKED') ||
    (scrapeStatusBlocked(scrape) && qaUpper && !qaIsPass(qaUpper));

  if (!qa && blockedNoImage) {
    return {
      variant: 'fail_blocked_image',
      lead: 'Run stopped — no product image.',
      detail:
        String(input.qaIssues || '').trim() ||
        'Scrape hit bot protection or returned no image URL. Images and Shopify were skipped on purpose.',
      nextSteps: [
        'Paste a direct .jpg/.png URL in Product image URL on the sheet.',
        'Enable Force browser on Product tab, then RETRY.',
        'Or use a competitor URL that allows automated scrape.',
      ],
    };
  }

  if (!qa) return null;

  const score = Number(input.aiScore || 0);
  const scoreLabel = Number.isFinite(score) && score > 0 ? ` (score ${score})` : '';
  const shopify = String(input.shopifyProductUrl || '').trim();
  if (qaUpper.startsWith('BLOCKED') || qaUpper === 'BLOCKED_NO_IMAGE') {
    return {
      variant: 'fail_blocked_image',
      lead: 'Run stopped — no product image.',
      detail:
        String(input.qaIssues || '').trim() ||
        'Could not scrape a product photo (bot wall or thin page). Listing and Shopify were not started.',
      nextSteps: [
        'Paste a direct image URL in Product image URL on the sheet.',
        'Enable Force browser and RETRY from Product tab.',
        'Batch: fix the row, then GO again — other URLs keep processing.',
      ],
    };
  }

  if (qaIsPass(qaUpper)) {
    return {
      variant: 'pass',
      lead: `Quality check passed${scoreLabel}.`,
      detail: 'Scrape, CDN images, listing copy, QA, and Shopify draft completed.',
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
    return 'Still working — images, listing, QA, and Shopify continue in the background.';
  }
  return null;
}