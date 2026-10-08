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
};

/**
 * Send every pending row in a saved batch to n8n (same sheet prep + webhook as the Product tab).
 * One URL after another so two rows are not written at the same instant.
 */
export async function dispatchBatchToN8n(
  batchId: string,
  qaUserId: string,
): Promise<BatchDispatchResult> {
  const prisma = getPrisma();
  if (!prisma) throw new Error('DATABASE_URL not set');

  const items = await prisma.batchItem.findMany({
    where: { batch_id: batchId, status: 'pending' },
    orderBy: { position: 'asc' },
  });

  const started: BatchDispatchResult['started'] = [];
  const failed: BatchDispatchResult['failed'] = [];

  for (const item of items) {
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
      started.push({ url: item.product_url, jobId: job.id });
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Failed to start';
      if (jobId) await updateJobStatus(jobId, 'failed', message).catch(() => undefined);
      await prisma.batchItem.update({
        where: { id: item.id },
        data: { status: 'failed', error_message: message.slice(0, 500), finished_at: new Date() },
      });
      failed.push({ url: item.product_url, error: message });
    }
  }

  await prisma.batch.update({
    where: { id: batchId },
    data: {
      status: started.length > 0 ? 'running' : failed.length > 0 ? 'failed' : 'ready',
    },
  });

  return { started, failed };
}
