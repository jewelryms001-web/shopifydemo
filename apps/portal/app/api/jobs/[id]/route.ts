import { NextResponse } from 'next/server';
import { findSheetRowByUrl } from '@/lib/google-sheets';
import { imageViewsSummary, resolveGeneratedFrontUrl } from '@/lib/image-views';
import { getJob, getRunSnapshotByJobId } from '@/lib/jobs-pg';
import {
  isPortalCancelledJob,
  scheduleFinalizeJobFromSheetRow,
} from '@/lib/job-sheet-finalize';
import { resolveVendorFromUrl } from '@/lib/lookup-enrich';
import {
  isSheetRowPreviewable,
  isSheetRowWaitingForShopify,
  mapSheetRowToProduct,
  mergeProductFromLiveSheet,
  normalizeSheetCellUrl,
  sheetRowFingerprint,
  sheetRowOutcomeForJob,
  sheetRowQaFailureMessage,
} from '@/lib/sheet-to-product';

export const runtime = 'nodejs';

type Params = { params: Promise<{ id: string }> };

function buildSheetPreview(row: Record<string, string>) {
  const views = imageViewsSummary(row);
  return {
    scrapeStatus: row['Scrape Status'] || '',
    qaStatus: row['QA Status'] || '',
    title: row['Title'] || '',
    productImageUrl: row['Product image URL'] || '',
    generatedImageUrl: resolveGeneratedFrontUrl(row),
    generatedFrontUrl: views.frontUrl,
    generatedBackUrl: views.backUrl,
    generatedMaterialUrl: views.materialUrl,
    imageViewsStatus: views.status,
    modelFaceId: views.modelFaceId,
    shopifyProductUrl: normalizeSheetCellUrl(row['Shopify Product URL'] || ''),
    vendor:
      String(row['Vendor'] || '').trim() ||
      resolveVendorFromUrl(row['Product URL'] || ''),
  };
}

function staleCompleteHint(
  row: Record<string, string>,
  baseline: string | null | undefined,
  jobCreatedAt?: string,
) {
  if (!baseline) return undefined;
  if (sheetRowFingerprint(row) !== baseline) return undefined;
  const batch = String(row['Batch run'] || '').trim().toUpperCase();
  const scrape = String(row['Scrape Status'] || '').trim();
  const ageMs = jobCreatedAt ? Date.now() - new Date(jobCreatedAt).getTime() : 0;
  const n8nLikelyExitedEarly =
    ageMs > 90_000 && batch === 'RETRY' && !scrape && !String(row['Title'] || '').trim();

  if (batch === 'RETRY') {
    const base =
      'Sheet still shows pre-RETRY values — waiting for n8n to write new Scrape/QA/Shopify columns (or use Refresh sheet).';
    if (n8nLikelyExitedEarly) {
      return `${base} If n8n already finished in a few seconds (often after “Stamp sheet SKU”), open that execution: check Validate → needs_scrape and whether “Needs scrape” took the false branch. Use Stop in the portal to exit Processing while you fix n8n or the sheet row.`;
    }
    return base;
  }
  return 'Sheet matches values from when this Run started — waiting for n8n to update the row.';
}

export async function GET(_req: Request, { params }: Params) {
  try {
    return await getJobPollResponse(params);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Job poll failed';
    console.error('[jobs poll]', message, e);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

async function getJobPollResponse(params: Promise<{ id: string }>) {
  const { id } = await params;
  const job = await getJob(id);
  if (!job) {
    return NextResponse.json({ error: 'Job not found' }, { status: 404 });
  }

  if (job.status === 'failed' && !isPortalCancelledJob(job)) {
    const saved = await getRunSnapshotByJobId(job.id);
    const row = await findSheetRowByUrl(job.product_url);
    const sheetProduct = row ? mapSheetRowToProduct(row, job.product_url) : null;
    return NextResponse.json({
      jobId: job.id,
      status: job.status,
      error: job.error_message,
      product: saved || sheetProduct,
      qaFailed: true,
    });
  }

  const row = await findSheetRowByUrl(job.product_url);
  const sheetPreview = row ? buildSheetPreview(row) : null;
  const sheetProduct = row ? mapSheetRowToProduct(row, job.product_url) : null;
  const outcome = row ? sheetRowOutcomeForJob(row, job.sheet_baseline_fp) : 'running';
  const completeForJob = outcome === 'success';
  const qaFailedForJob = outcome === 'qa_failed';
  const waitingForFresh =
    row &&
    outcome === 'running' &&
    job.status !== 'complete' &&
    isSheetRowPreviewable(row) &&
    sheetRowFingerprint(row) === (job.sheet_baseline_fp || '');

  if (job.status === 'complete') {
    const saved = await getRunSnapshotByJobId(job.id);
    const snapshot = mergeProductFromLiveSheet(saved || sheetProduct, sheetProduct);
    return NextResponse.json({
      jobId: job.id,
      status: 'complete',
      product: snapshot,
      sheetProduct,
      sheetPreview,
      sheetRowFound: Boolean(row),
      runSnapshot: Boolean(saved),
      polledAt: new Date().toISOString(),
    });
  }

  if (row && completeForJob) {
    const product = mapSheetRowToProduct(row, job.product_url);
    scheduleFinalizeJobFromSheetRow(job.id, job.product_url, row, 'complete');
    return NextResponse.json({
      jobId: job.id,
      status: 'complete',
      product,
      sheetProduct: product,
      sheetPreview,
      sheetRowFound: true,
      finalizeScheduled: true,
      polledAt: new Date().toISOString(),
    });
  }

  if (row && qaFailedForJob) {
    const message = sheetRowQaFailureMessage(row);
    const product = mapSheetRowToProduct(row, job.product_url);
    scheduleFinalizeJobFromSheetRow(job.id, job.product_url, row, 'failed', message);
    return NextResponse.json({
      jobId: job.id,
      status: 'failed',
      qaFailed: true,
      error: message,
      product,
      sheetProduct: product,
      sheetPreview,
      sheetRowFound: true,
      finalizeScheduled: true,
      polledAt: new Date().toISOString(),
    });
  }

  const partialProduct =
    row && isSheetRowPreviewable(row)
      ? mapSheetRowToProduct(row, job.product_url)
      : undefined;

  return NextResponse.json({
    jobId: job.id,
    status: job.status === 'queued' ? 'running' : job.status,
    sheetRowFound: Boolean(row),
    sheetPreview,
    sheetProduct: partialProduct || sheetProduct,
    partialProduct,
    completeForJob: false,
    qaFailedForJob: false,
    sheetOutcome: outcome,
    waitingForFreshSheet: waitingForFresh,
    staleCompleteHint: row
      ? staleCompleteHint(row, job.sheet_baseline_fp, job.created_at)
      : undefined,
    polledAt: new Date().toISOString(),
    sheetHint: row
      ? undefined
      : 'No sheet row found for this URL. On Render, GOOGLE_SHEETS_ID and GOOGLE_SHEETS_RANGE must match n8n (Master_Sheetv1, columns through Batch run).',
    waitingForShopify: Boolean(row && isSheetRowWaitingForShopify(row)),
    waitingHint:
      row && isSheetRowWaitingForShopify(row)
        ? (() => {
            const hasImgbb = Boolean(resolveGeneratedFrontUrl(row).trim());
            const batch = String(row['Batch run'] || '').trim().toUpperCase();
            return [
              'QA passed — Shopify step still running (Create product → Download ImgBB for Shopify → image upload).',
              'This often takes 2–8 minutes; ImgBB may retry up to 4 times with backoff.',
              hasImgbb
                ? 'Generated Image URL is on the sheet — n8n is attaching it to Shopify.'
                : 'If it fails, check n8n node “Download ImgBB for Shopify” on the execution.',
              batch === 'RETRY' || batch === 'GO'
                ? 'After an ImgBB rate limit, wait 5+ minutes before Run again (keep Generated Image URL on the row).'
                : '',
            ]
              .filter(Boolean)
              .join(' ');
          })()
        : row &&
            !completeForJob &&
            !(sheetPreview?.scrapeStatus || sheetPreview?.title)
          ? 'Row has portal lookups (e.g. Vendor) but n8n has not written Scrape Status yet — open n8n Executions; green runs that finish in 1–2s are often "nothing to process" (row skipped).'
          : undefined,
  });
}
