import { NextResponse } from 'next/server';
import { fetchSheetRowIfComplete } from '@/lib/google-sheets';
import { getJob, updateJobStatus } from '@/lib/jobs-pg';
import {
  isSheetRowPreviewable,
  mapSheetRowToProduct,
  normalizeSheetCellUrl,
} from '@/lib/sheet-to-product';
import { insertProduct } from '@/lib/db';

export const runtime = 'nodejs';

type Params = { params: Promise<{ id: string }> };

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

  if (job.status === 'complete') {
    const { row, complete } = await fetchSheetRowIfComplete(job.product_url);
    if (row && complete) {
      const product = mapSheetRowToProduct(row, job.product_url);
      return NextResponse.json({
        jobId: job.id,
        status: 'complete',
        product,
      });
    }
  }

  const { row, complete } = await fetchSheetRowIfComplete(job.product_url);
  if (row && complete) {
    const product = mapSheetRowToProduct(row, job.product_url);
    insertProduct(product);
    await updateJobStatus(job.id, 'complete');
    return NextResponse.json({
      jobId: job.id,
      status: 'complete',
      product,
    });
  }

  const sheetPreview = row
    ? {
        scrapeStatus: row['Scrape Status'] || '',
        qaStatus: row['QA Status'] || '',
        title: row['Title'] || '',
        productImageUrl: row['Product image URL'] || '',
        generatedImageUrl: row['Generated Image URL'] || '',
        shopifyProductUrl: normalizeSheetCellUrl(row['Shopify Product URL'] || ''),
        vendor: row['Vendor'] || '',
      }
    : null;

  const partialProduct =
    row && isSheetRowPreviewable(row)
      ? mapSheetRowToProduct(row, job.product_url)
      : undefined;

  return NextResponse.json({
    jobId: job.id,
    status: job.status === 'queued' ? 'running' : job.status,
    sheetRowFound: Boolean(row),
    sheetPreview,
    partialProduct,
    polledAt: new Date().toISOString(),
    sheetHint: row
      ? undefined
      : 'No sheet row found for this URL. On Render, GOOGLE_SHEETS_ID and GOOGLE_SHEETS_RANGE must match n8n (Master_Sheetv1!A:BF).',
    waitingHint:
      row &&
      !complete &&
      !(sheetPreview?.scrapeStatus || sheetPreview?.title)
        ? 'Row has portal lookups (e.g. Vendor) but n8n has not written Scrape Status yet — open n8n Executions; green runs that finish in 1–2s are often "nothing to process" (row skipped).'
        : undefined,
  });
}
