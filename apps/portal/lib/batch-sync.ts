import { continueBatchDispatch } from './batch-dispatch';
import type { BatchItemRow, BatchSummary } from './batches-pg';
import { getIntegrationMode } from './integration';
import { getBatchWithItems } from './batches-pg';
import { syncOneBatchItemFromSheet } from './batch-sheet-sync-item';
import { findSheetRowByUrl, sheetsConfigured } from './google-sheets';
import { getPrisma } from './prisma';
import { imageViewsSummary, resolveGeneratedFrontUrl } from './image-views';
import { normalizeSheetCellUrl } from './sheet-to-product';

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
  /** Sheet says terminal (PASS/fail + Shopify) while DB row may still be catching up. */
  sheetTerminal: boolean;
  waitingForShopify: boolean;
};

export type BatchItemView = BatchItemRow & { live: BatchItemLive | null };

function liveFromRow(row: Record<string, string> | null): BatchItemLive | null {
  if (!row) return null;
  const title = String(row['Title'] || '').trim();
  const scrapeStatus = String(row['Scrape Status'] || '').trim();
  const qaStatus = String(row['QA Status'] || '').trim();
  if (!title && !scrapeStatus && !qaStatus) return null;
  const views = imageViewsSummary(row);
  const shopifyProductUrl = normalizeSheetCellUrl(row['Shopify Product URL'] || '');
  const qaU = qaStatus.toUpperCase();
  const statusU = String(row['Status'] || '').trim().toUpperCase();
  const batch = String(row['Batch run'] || '').trim().toUpperCase();
  const sheetTerminal =
    (qaU.startsWith('FAIL') && Boolean(title && scrapeStatus)) ||
    (shopifyProductUrl.startsWith('http') && (qaU === 'PASS' || qaU === 'PASS_NO_IMAGE')) ||
    batch === 'DONE' ||
    statusU === 'LIVE_DRAFT';
  const waitingForShopify =
    (qaU === 'PASS' || qaU === 'PASS_NO_IMAGE') &&
    !shopifyProductUrl.startsWith('http') &&
    Boolean(title && scrapeStatus);
  return {
    title,
    scrapeStatus,
    qaStatus,
    aiScore: String(row['AI Score'] || '').trim(),
    shopifyProductUrl,
    imageUrl: resolveGeneratedFrontUrl(row) || String(row['Product image URL'] || '').trim(),
    imageViewsStatus: views.status,
    generatedBackUrl: views.backUrl,
    generatedMaterialUrl: views.materialUrl,
    sheetTerminal,
    waitingForShopify,
  };
}

async function refreshBatchAggregateStatus(batchId: string) {
  const prisma = getPrisma();
  if (!prisma) return;
  const fresh = await prisma.batchItem.findMany({
    where: { batch_id: batchId },
    select: { status: true },
  });
  const complete = fresh.filter((i) => i.status === 'complete').length;
  const failed = fresh.filter((i) => i.status === 'failed').length;
  const still = fresh.some((i) => ['pending', 'queued', 'running'].includes(i.status));
  const prev = await prisma.batch.findUnique({
    where: { id: batchId },
    select: { status: true },
  });
  const cancelled = prev?.status === 'cancelled';
  await prisma.batch.update({
    where: { id: batchId },
    data: {
      complete_count: complete,
      failed_count: failed,
      status: cancelled
        ? 'cancelled'
        : still
          ? 'running'
          : complete + failed > 0
            ? 'complete'
            : 'ready',
    },
  });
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

  const batchMeta = await prisma.batch.findUnique({
    where: { id: batchId },
    select: { created_by_qa_user_id: true, status: true },
  });

  if (sheetsConfigured() && batchMeta?.status !== 'cancelled') {
    const items = await prisma.batchItem.findMany({
      where: { batch_id: batchId },
      include: { job: true },
    });
    for (const item of items) {
      try {
        await syncOneBatchItemFromSheet(item);
      } catch (e) {
        console.error('[syncBatchProgress]', item.id, e);
      }
    }

    await refreshBatchAggregateStatus(batchId);

    if (
      batchMeta?.created_by_qa_user_id &&
      getIntegrationMode() === 'n8n'
    ) {
      const pendingLeft = await prisma.batchItem.count({
        where: { batch_id: batchId, status: 'pending' },
      });
      if (pendingLeft > 0) {
        try {
          await continueBatchDispatch(batchId, batchMeta.created_by_qa_user_id);
          await refreshBatchAggregateStatus(batchId);
        } catch (e) {
          console.error('[syncBatchProgress] continue dispatch', batchId, e);
        }
      }
    }
  }

  const loaded = await getBatchWithItems(batchId);
  if (!loaded) return null;

  const items: BatchItemView[] = [];
  for (const item of loaded.items) {
    let live: BatchItemLive | null = null;
    if (sheetsConfigured()) {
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