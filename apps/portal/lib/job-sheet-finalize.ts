import { markBatchItemForJobTerminal } from './batch-item-terminal';
import type { ProductJob } from './jobs-pg';
import { getJob, insertRunSnapshot, updateJobStatus } from './jobs-pg';
import type { ProductRecord } from './product-types';
import { mapSheetRowToProduct } from './sheet-to-product';
import { freezePortalVariantPreset } from './variant-source';
import { insertProduct } from './db';

const finalizingJobIds = new Set<string>();

export function isPortalCancelledJob(job: ProductJob): boolean {
  return (
    job.status === 'failed' &&
    String(job.error_message || '').includes('Cancelled in portal')
  );
}

export async function finalizeJobFromSheetRow(
  jobId: string,
  productUrl: string,
  row: Record<string, string>,
  outcome: 'complete' | 'failed',
  errorMessage?: string | null,
): Promise<ProductRecord> {
  const product = mapSheetRowToProduct(row, productUrl);
  product.portalVariantPresetSnapshot = freezePortalVariantPreset(product);
  try {
    insertProduct(product);
  } catch (e) {
    console.error('[finalizeJobFromSheetRow] local SQLite insert failed', jobId, e);
  }
  await insertRunSnapshot(jobId, productUrl, product);
  await updateJobStatus(jobId, outcome, errorMessage ?? null);
  await markBatchItemForJobTerminal(jobId, outcome, errorMessage ?? null);
  return product;
}

/** Persist History without blocking the poll response (avoids Render 502 on heavy finalize). */
export function scheduleFinalizeJobFromSheetRow(
  jobId: string,
  productUrl: string,
  row: Record<string, string>,
  outcome: 'complete' | 'failed',
  errorMessage?: string | null,
) {
  if (finalizingJobIds.has(jobId)) return;
  finalizingJobIds.add(jobId);
  void (async () => {
    try {
      const fresh = await getJob(jobId);
      if (!fresh) return;
      if (outcome === 'complete' && fresh.status === 'complete') return;
      if (
        outcome === 'failed' &&
        fresh.status === 'failed' &&
        !isPortalCancelledJob(fresh)
      ) {
        return;
      }
      await finalizeJobFromSheetRow(jobId, productUrl, row, outcome, errorMessage);
    } catch (e) {
      console.error('[scheduleFinalizeJobFromSheetRow]', jobId, e);
    } finally {
      finalizingJobIds.delete(jobId);
    }
  })();
}
