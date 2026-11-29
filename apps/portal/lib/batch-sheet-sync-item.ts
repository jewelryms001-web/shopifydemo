import type { JobStatus } from './jobs-pg';
import { finalizeJobFromSheetRow } from './job-sheet-finalize';
import { markBatchItemForJobTerminal } from './batch-item-terminal';
import { findSheetRowByUrl } from './google-sheets';
import { getPrisma } from './prisma';
import {
  isSheetRowComplete,
  sheetRowOutcomeForJob,
  sheetRowQaFailureMessage,
} from './sheet-to-product';

type BatchItemWithJob = {
  id: string;
  product_url: string;
  status: string;
  job: {
    id: string;
    status: string;
    sheet_baseline_fp: string | null;
    created_at: Date;
  } | null;
};

/**
 * Reconcile one batch item from the sheet and/or an already-terminal job.
 * Returns true when item state may have changed.
 */
export async function syncOneBatchItemFromSheet(item: BatchItemWithJob): Promise<boolean> {
  const prisma = getPrisma();
  if (!prisma) return false;

  const job = item.job;
  const inFlightItem = ['pending', 'queued', 'running'].includes(item.status);

  if (job && (job.status === 'complete' || job.status === 'failed') && inFlightItem) {
    await markBatchItemForJobTerminal(job.id, job.status as JobStatus, null);
    return true;
  }

  if (!job || (job.status !== 'running' && job.status !== 'queued')) {
    return false;
  }

  const row = await findSheetRowByUrl(item.product_url);
  if (!row) return false;

  let outcome = sheetRowOutcomeForJob(row, job.sheet_baseline_fp);
  if (outcome === 'running' && isSheetRowComplete(row) && inFlightItem) {
    const ageMs = Date.now() - job.created_at.getTime();
    const hasFreshOutput = Boolean(
      String(row['Scrape Status'] || '').trim() && String(row['QA Status'] || '').trim(),
    );
    if (ageMs > 45_000 && hasFreshOutput) {
      outcome = 'success';
    }
  }

  if (outcome === 'running') return false;

  const message = outcome === 'qa_failed' ? sheetRowQaFailureMessage(row) : null;
  await finalizeJobFromSheetRow(
    job.id,
    item.product_url,
    row,
    outcome === 'success' ? 'complete' : 'failed',
    message,
  );
  return true;
}