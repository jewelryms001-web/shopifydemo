import { NextResponse } from 'next/server';
import { findSheetRowByUrl } from '@/lib/google-sheets';
import {
  isPortalCancelledJob,
  scheduleFinalizeJobFromSheetRow,
} from '@/lib/job-sheet-finalize';
import { getLatestJobForProductUrl, getRunSnapshotByJobId } from '@/lib/jobs-pg';
import {
  mapSheetRowToProduct,
  sheetRowOutcomeForJob,
  sheetRowQaFailureMessage,
} from '@/lib/sheet-to-product';

export const runtime = 'nodejs';

/** After Stop waiting, n8n may still finish — sync sheet outcome into Postgres History. */
export async function POST(req: Request) {
  let body: { url?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const url = String(body.url || '').trim();
  if (!url.startsWith('http')) {
    return NextResponse.json({ error: 'Paste a valid product URL' }, { status: 400 });
  }

  const job = await getLatestJobForProductUrl(url);
  if (!job) {
    return NextResponse.json({ reconciled: false, reason: 'no_job_for_url' });
  }

  if (job.status === 'complete') {
    const saved = await getRunSnapshotByJobId(job.id);
    return NextResponse.json({
      reconciled: true,
      alreadyComplete: true,
      jobId: job.id,
      product: saved || null,
    });
  }

  const row = await findSheetRowByUrl(url);
  if (!row) {
    return NextResponse.json({ reconciled: false, reason: 'no_sheet_row', jobId: job.id });
  }

  const canReconcile =
    job.status === 'running' ||
    job.status === 'queued' ||
    isPortalCancelledJob(job);
  if (!canReconcile) {
    return NextResponse.json({
      reconciled: false,
      reason: 'job_not_open',
      jobId: job.id,
      jobStatus: job.status,
    });
  }

  const outcome = sheetRowOutcomeForJob(row, job.sheet_baseline_fp);
  if (outcome === 'success') {
    const product = mapSheetRowToProduct(row, job.product_url);
    scheduleFinalizeJobFromSheetRow(job.id, job.product_url, row, 'complete');
    return NextResponse.json({
      reconciled: true,
      status: 'complete',
      jobId: job.id,
      product,
      finalizeScheduled: true,
    });
  }
  if (outcome === 'qa_failed') {
    const message = sheetRowQaFailureMessage(row);
    const product = mapSheetRowToProduct(row, job.product_url);
    scheduleFinalizeJobFromSheetRow(job.id, job.product_url, row, 'failed', message);
    return NextResponse.json({
      reconciled: true,
      status: 'failed',
      jobId: job.id,
      product,
      error: message,
      finalizeScheduled: true,
    });
  }

  return NextResponse.json({
    reconciled: false,
    reason: 'sheet_still_running',
    jobId: job.id,
    sheetOutcome: outcome,
    sheetProduct: mapSheetRowToProduct(row, url),
  });
}
