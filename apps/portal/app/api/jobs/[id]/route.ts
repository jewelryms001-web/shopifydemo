import { NextResponse } from 'next/server';
import { fetchSheetRowIfComplete } from '@/lib/google-sheets';
import { getJob, updateJobStatus } from '@/lib/jobs-pg';
import { mapSheetRowToProduct } from '@/lib/sheet-to-product';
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

  return NextResponse.json({
    jobId: job.id,
    status: job.status === 'queued' ? 'running' : job.status,
    sheetPreview: row
      ? {
          scrapeStatus: row['Scrape Status'] || '',
          qaStatus: row['QA Status'] || '',
          title: row['Title'] || '',
          productImageUrl: row['Product image URL'] || '',
          generatedImageUrl: row['Generated Image URL'] || '',
          shopifyProductUrl: row['Shopify Product URL'] || '',
        }
      : null,
  });
}
