import type { ProductJob } from './jobs-pg';
import { insertRunSnapshot, updateJobStatus } from './jobs-pg';
import type { ProductRecord } from './product-types';
import { mapSheetRowToProduct } from './sheet-to-product';
import { freezePortalVariantPreset } from './variant-source';
import { insertProduct } from './db';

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
  insertProduct(product);
  await insertRunSnapshot(jobId, productUrl, product);
  await updateJobStatus(jobId, outcome, errorMessage ?? null);
  return product;
}
