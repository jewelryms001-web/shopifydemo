import { NextResponse } from 'next/server';
import { findSheetRowByUrl } from '@/lib/google-sheets';
import {
  getJob,
  getRunSnapshotByJobId,
  insertRunSnapshot,
  updateJobStatus,
} from '@/lib/jobs-pg';
import {
  isSheetRowCompleteForJob,
  isSheetRowPreviewable,
  mapSheetRowToProduct,
  normalizeSheetCellUrl,
  sheetRowFingerprint,
} from '@/lib/sheet-to-product';
import { insertProduct } from '@/lib/db';

export const runtime = 'nodejs';

type Params = { params: Promise<{ id: string }> };

function buildSheetPreview(row: Record<string, string>) {
  return {
    scrapeStatus: row['Scrape Status'] || '',
    qaStatus: row['QA Status'] || '',
    title: row['Title'] || '',
    productImageUrl: row['Product image URL'] || '',
    generatedImageUrl: row['Generated Image URL'] || '',
    shopifyProductUrl: normalizeSheetCellUrl(row['Shopify Product URL'] || ''),
    vendor: row['Vendor'] || '',
  };
}

function staleCompleteHint(
  row: Record<string, string>,
  baseline: string | null | undefined,
) {
  if (!baseline) return undefined;
  if (sheetRowFingerprint(row) !== baseline) return undefined;
  const batch = String(row['Batch run'] || '').trim().toUpperCase();
  if (batch === 'RETRY') {
    return 'Sheet still shows pre-RETRY values — waiting for n8n to write new Scrape/QA/Shopify columns (or use Refresh sheet).';
  }
  return 'Sheet matches values from when this Run started — waiting for n8n to update the row.';
}

async function finalizeJobFromRow(
  jobId: string,
  productUrl: string,
  row: Record<string, string>,
) {
  const product = mapSheetRowToProduct(row, productUrl);
  insertProduct(product);
  await insertRunSnapshot(jobId, productUrl, product);
  await updateJobStatus(jobId, 'complete');
  return product;
}

export async function GET(_req: Request, { params }: Params) {
  const { id } = await params;
  const job = await getJob(id);
  if (!job) {
    return NextResponse.json({ error: 'Job not found' }, { status: 404 });
  }

  if (job.status === 'failed') {
    return NextResponse.json({
      jobId: job.id,
      status: job.status,
      error: job.error_message,
    });
  }

  const row = await findSheetRowByUrl(job.product_url);
  const sheetPreview = row ? buildSheetPreview(row) : null;
  const sheetProduct = row ? mapSheetRowToProduct(row, job.product_url) : null;
  const completeForJob =
    row && isSheetRowCompleteForJob(row, job.sheet_baseline_fp);
  const waitingForFresh =
    row &&
    !completeForJob &&
    job.status !== 'complete' &&
    isSheetRowPreviewable(row) &&
    sheetRowFingerprint(row) === (job.sheet_baseline_fp || '');

  if (job.status === 'complete') {
    const saved = await getRunSnapshotByJobId(job.id);
    const snapshot = saved || sheetProduct;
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
    const product = await finalizeJobFromRow(job.id, job.product_url, row);
    return NextResponse.json({
      jobId: job.id,
      status: 'complete',
      product,
      sheetProduct: product,
      sheetPreview,
      sheetRowFound: true,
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
    waitingForFreshSheet: waitingForFresh,
    staleCompleteHint: row ? staleCompleteHint(row, job.sheet_baseline_fp) : undefined,
    polledAt: new Date().toISOString(),
    sheetHint: row
      ? undefined
      : 'No sheet row found for this URL. On Render, GOOGLE_SHEETS_ID and GOOGLE_SHEETS_RANGE must match n8n (Master_Sheetv1!A:BF).',
    waitingHint:
      row &&
      !completeForJob &&
      !(sheetPreview?.scrapeStatus || sheetPreview?.title)
        ? 'Row has portal lookups (e.g. Vendor) but n8n has not written Scrape Status yet — open n8n Executions; green runs that finish in 1–2s are often "nothing to process" (row skipped).'
        : undefined,
  });
}
