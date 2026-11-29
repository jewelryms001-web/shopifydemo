import { parseRunAudience } from './audience-gender';
import type { ModelFaceAudience } from './model-face-audience';
import { resolveModelFaceForRun } from './model-faces-pg';
import { findSheetRowByUrl, prepareSheetRowForProductUrl } from './google-sheets';
import { createJob, updateJobSheetBaseline, updateJobStatus } from './jobs-pg';
import { triggerN8nProductUrl } from './n8n-webhook';
import { getPrisma } from './prisma';
import type { ProductPeek } from './product-peek-types';
import { sheetRowFingerprint } from './sheet-to-product';
import { DEFAULT_VARIANT_QTY } from './variant-commerce';

export type BatchDispatchResult = {
  started: { url: string; jobId: string }[];
  failed: { url: string; error: string }[];
  /** Items still waiting because concurrency slots are full. */
  queuedPending: number;
};

const IN_FLIGHT_ITEM_STATUSES = ['queued', 'running'] as const;

async function countInFlight(batchId: string): Promise<number> {
  const prisma = getPrisma();
  if (!prisma) return 0;
  return prisma.batchItem.count({
    where: { batch_id: batchId, status: { in: [...IN_FLIGHT_ITEM_STATUSES] } },
  });
}

async function dispatchOneBatchItem(
  item: {
    id: string;
    product_url: string;
    audience_override: string | null;
    title_hint: string | null;
    peek_json: unknown;
  },
  qaUserId: string,
): Promise<{ url: string; jobId: string } | { url: string; error: string }> {
  const prisma = getPrisma();
  if (!prisma) throw new Error('DATABASE_URL not set');

  const claimed = await prisma.batchItem.updateMany({
    where: { id: item.id, status: 'pending' },
    data: { status: 'queued' },
  });
  if (claimed.count === 0) {
    return { url: item.product_url, error: 'Already started or skipped' };
  }

  let jobId: string | null = null;
  try {
    const audience = parseRunAudience(item.audience_override);
    if (!audience) {
      throw new Error('Audience missing — pick Men / Women / Kids / Unisex, click Check URLs, then Run batch again');
    }
    const peek = (item.peek_json as ProductPeek | null) ?? null;
    const faceAudience = audience as ModelFaceAudience;
    const resolvedFace = await resolveModelFaceForRun({ audience: faceAudience });
    const job = await createJob(item.product_url, qaUserId, item.id);
    jobId = job.id;
    await prepareSheetRowForProductUrl(item.product_url, {
      audienceGender: audience === 'unisex' ? undefined : audience,
      audienceLabel: audience === 'unisex' ? 'Unisex' : undefined,
      competitorTitle: item.title_hint?.trim() || peek?.title || undefined,
      competitorDescription: peek?.description || undefined,
      modelFaceId: resolvedFace?.id,
      inventoryQuantity: DEFAULT_VARIANT_QTY,
    });
    const baselineRow = await findSheetRowByUrl(item.product_url);
    if (baselineRow) {
      await updateJobSheetBaseline(job.id, sheetRowFingerprint(baselineRow));
    }
    await triggerN8nProductUrl(item.product_url, job.id);
    await updateJobStatus(job.id, 'running');
    await prisma.batchItem.update({
      where: { id: item.id },
      data: { status: 'running', started_at: new Date(), error_message: null },
    });
    return { url: item.product_url, jobId: job.id };
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed to start';
    if (jobId) await updateJobStatus(jobId, 'failed', message).catch(() => undefined);
    await prisma.batchItem.update({
      where: { id: item.id },
      data: { status: 'failed', error_message: message.slice(0, 500), finished_at: new Date() },
    });
    return { url: item.product_url, error: message };
  }
}

async function refreshBatchCounts(batchId: string) {
  const prisma = getPrisma();
  if (!prisma) return;
  const fresh = await prisma.batchItem.findMany({
    where: { batch_id: batchId },
    select: { status: true },
  });
  const complete = fresh.filter((i) => i.status === 'complete').length;
  const failed = fresh.filter((i) => i.status === 'failed').length;
  const still = fresh.some((i) =>
    ['pending', 'queued', 'running'].includes(i.status),
  );
  await prisma.batch.update({
    where: { id: batchId },
    data: {
      complete_count: complete,
      failed_count: failed,
      status: still ? 'running' : complete + failed > 0 ? 'complete' : 'ready',
    },
  });
}

/**
 * Start pending items until `concurrency_limit` in-flight slots are used.
 * Called on Run batch and again when an item finishes (batch poll sync).
 */
export async function continueBatchDispatch(
  batchId: string,
  qaUserId: string,
): Promise<BatchDispatchResult> {
  const prisma = getPrisma();
  if (!prisma) throw new Error('DATABASE_URL not set');

  const batch = await prisma.batch.findUnique({
    where: { id: batchId },
    select: { concurrency_limit: true, status: true },
  });
  if (!batch) throw new Error('Batch not found');

  const limit = Math.max(1, batch.concurrency_limit);
  let active = await countInFlight(batchId);

  const started: BatchDispatchResult['started'] = [];
  const failed: BatchDispatchResult['failed'] = [];

  if (batch.status !== 'running' && batch.status !== 'ready') {
    const pendingCount = await prisma.batchItem.count({
      where: { batch_id: batchId, status: 'pending' },
    });
    return { started, failed, queuedPending: pendingCount };
  }

  const items = await prisma.batchItem.findMany({
    where: { batch_id: batchId, status: 'pending' },
    orderBy: { position: 'asc' },
  });

  for (const item of items) {
    if (active >= limit) break;
    const result = await dispatchOneBatchItem(item, qaUserId);
    if ('jobId' in result) {
      started.push({ url: result.url, jobId: result.jobId });
      active += 1;
    } else if (result.error !== 'Already started or skipped') {
      failed.push({ url: result.url, error: result.error });
    }
  }

  const pendingLeft = await prisma.batchItem.count({
    where: { batch_id: batchId, status: 'pending' },
  });

  if (started.length > 0 || pendingLeft > 0 || active > 0) {
    await prisma.batch.update({
      where: { id: batchId },
      data: { status: 'running' },
    });
  }
  await refreshBatchCounts(batchId);

  return { started, failed, queuedPending: pendingLeft };
}

/** First dispatch wave when a batch is saved (respects concurrency_limit). */
export async function dispatchBatchToN8n(
  batchId: string,
  qaUserId: string,
): Promise<BatchDispatchResult> {
  const prisma = getPrisma();
  if (!prisma) throw new Error('DATABASE_URL not set');
  await prisma.batch.update({
    where: { id: batchId },
    data: { status: 'running' },
  });
  return continueBatchDispatch(batchId, qaUserId);
}