import type { BatchItemRow, BatchSummary } from './batches-pg';
import { getBatchWithItems } from './batches-pg';
import { findSheetRowByUrl, sheetsConfigured } from './google-sheets';
import { finalizeJobFromSheetRow } from './job-sheet-finalize';
import { getPrisma } from './prisma';
import { imageViewsSummary, resolveGeneratedFrontUrl } from './image-views';
import {
  normalizeSheetCellUrl,
  sheetRowOutcomeForJob,
  sheetRowQaFailureMessage,
} from './sheet-to-product';

export type BatchItemLive = {
  title: string;
  scrapeStatus: string;
  qaStatus: string;
  aiScore: string;
  shopifyProductUrl: string;
  imageUrl: string;
  imageViewsStatus: string;
  generatedBackUrl: string;
  generatedMaterialUrl: string;
};

export type BatchItemView = BatchItemRow & { live: BatchItemLive | null };

function liveFromRow(row: Record<string, string> | null): BatchItemLive | null {
  if (!row) return null;
  const title = String(row['Title'] || '').trim();
  const scrapeStatus = String(row['Scrape Status'] || '').trim();
  const qaStatus = String(row['QA Status'] || '').trim();
  if (!title && !scrapeStatus && !qaStatus) return null;
  const views = imageViewsSummary(row);
  return {
    title,
    scrapeStatus,
    qaStatus,
    aiScore: String(row['AI Score'] || '').trim(),
    shopifyProductUrl: normalizeSheetCellUrl(row['Shopify Product URL'] || ''),
    imageUrl: resolveGeneratedFrontUrl(row) || String(row['Product image URL'] || '').trim(),
    imageViewsStatus: views.status,
    generatedBackUrl: views.backUrl,
    generatedMaterialUrl: views.materialUrl,
  };
}

/**
 * Read the sheet for each in-flight batch URL, finish the portal job when n8n has written
 * QA or a Shopify URL (that is what History stores), and refresh batch status counts.
 */
export async function syncBatchProgress(batchId: string): Promise<{
  batch: BatchSummary;
  items: BatchItemView[];
} | null> {
  const prisma = getPrisma();
  if (!prisma) return null;

  if (sheetsConfigured()) {
    const items = await prisma.batchItem.findMany({
      where: { batch_id: batchId },
      include: { job: true },
    });
    for (const item of items) {
      const job = item.job;
      if (!job || (job.status !== 'running' && job.status !== 'queued')) continue;
      if (item.status !== 'running' && item.status !== 'queued' && item.status !== 'pending') continue;
      try {
        const row = await findSheetRowByUrl(item.product_url);
        if (!row) continue;
        const outcome = sheetRowOutcomeForJob(row, job.sheet_baseline_fp);
        if (outcome === 'running') continue;
        const message = outcome === 'qa_failed' ? sheetRowQaFailureMessage(row) : null;
        await finalizeJobFromSheetRow(
          job.id,
          item.product_url,
          row,
          outcome === 'success' ? 'complete' : 'failed',
          message,
        );
        await prisma.batchItem.update({
          where: { id: item.id },
          data: {
            status: outcome === 'success' ? 'complete' : 'failed',
            error_message: message,
            finished_at: new Date(),
          },
        });
      } catch (e) {
        console.error('[syncBatchProgress]', item.id, e);
      }
    }

    const fresh = await prisma.batchItem.findMany({
      where: { batch_id: batchId },
      select: { status: true },
    });
    const complete = fresh.filter((i) => i.status === 'complete').length;
    const failed = fresh.filter((i) => i.status === 'failed').length;
    const still = fresh.some((i) => i.status === 'pending' || i.status === 'queued' || i.status === 'running');
    await prisma.batch.update({
      where: { id: batchId },
      data: {
        complete_count: complete,
        failed_count: failed,
        status: still ? 'running' : complete + failed > 0 ? 'complete' : 'ready',
      },
    });
  }

  const loaded = await getBatchWithItems(batchId);
  if (!loaded) return null;

  const items: BatchItemView[] = [];
  for (const item of loaded.items) {
    let live: BatchItemLive | null = null;
    if (sheetsConfigured() && (item.status === 'running' || item.status === 'queued' || item.status === 'complete' || item.status === 'failed')) {
      try {
        live = liveFromRow(await findSheetRowByUrl(item.productUrl));
      } catch {
        live = null;
      }
    }
    items.push({ ...item, live });
  }
  return { batch: loaded.batch, items };
}
