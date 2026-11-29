import type { Prisma } from '@prisma/client';
import type { BatchValidatedRow, LiveUrlLookup } from './batch-validate';
import { normalizeBatchUrl, resolveBatchConcurrencyLimit } from './batch-validate';
import { getPrisma } from './prisma';
import type { ProductPeek } from './product-peek-types';
import type { ProductRecord } from './product-types';

/** Single-tenant until multi-tenant lands (docs/BATCH-UPLOAD-AND-MULTI-TENANT-PLAN.md §6). */
export const DEFAULT_TENANT_ID = 'default';

const LIVE_JOB_STATUSES = ['queued', 'running'];
const LIVE_ITEM_STATUSES = ['queued', 'running'];

/**
 * DB facts for the validator: which normalized URLs are live (queued/running) and which finished
 * before (latest snapshot has QA PASS or a Shopify Product URL).
 */
export async function lookupLiveUrls(
  normalizedUrls: string[],
  tenantId = DEFAULT_TENANT_ID,
): Promise<LiveUrlLookup> {
  const running = new Set<string>();
  const done = new Map<string, { qaStatus: string; shopifyProductUrl: string; at: string }>();
  const prisma = getPrisma();
  const unique = [...new Set(normalizedUrls.filter(Boolean))];
  if (!prisma || unique.length === 0) return { running, done };

  const [jobRows, itemRows, snapshots] = await Promise.all([
    prisma.productJob.findMany({
      select: { product_url: true, status: true, created_at: true },
      orderBy: { created_at: 'desc' },
      take: 1500,
    }),
    prisma.batchItem.findMany({
      where: { tenant_id: tenantId, normalized_url: { in: unique } },
      select: { normalized_url: true, status: true, created_at: true },
      orderBy: { created_at: 'desc' },
    }),
    prisma.runSheetSnapshot.findMany({
      orderBy: { created_at: 'desc' },
      take: 1000,
      select: { product_url: true, payload_json: true, created_at: true },
    }),
  ]);

  const wanted = new Set(unique);

  const latestJobByNorm = new Map<string, string>();
  for (const j of jobRows) {
    const n = normalizeBatchUrl(j.product_url).normalized;
    if (!wanted.has(n) || latestJobByNorm.has(n)) continue;
    latestJobByNorm.set(n, j.status);
  }
  for (const [n, status] of latestJobByNorm) {
    if (LIVE_JOB_STATUSES.includes(status as (typeof LIVE_JOB_STATUSES)[number])) running.add(n);
  }

  const latestItemByNorm = new Map<string, string>();
  for (const it of itemRows) {
    if (!wanted.has(it.normalized_url) || latestItemByNorm.has(it.normalized_url)) continue;
    latestItemByNorm.set(it.normalized_url, it.status);
  }
  for (const [n, status] of latestItemByNorm) {
    if (LIVE_ITEM_STATUSES.includes(status as (typeof LIVE_ITEM_STATUSES)[number])) running.add(n);
  }

  for (const s of snapshots) {
    const n = normalizeBatchUrl(s.product_url).normalized;
    if (!wanted.has(n) || done.has(n)) continue;
    const p = (s.payload_json ?? {}) as Partial<ProductRecord>;
    const qaStatus = String(p.qaStatus ?? '').trim();
    const shopifyProductUrl = String(p.shopifyProductUrl ?? '').trim();
    if (qaStatus.toUpperCase() === 'PASS' || shopifyProductUrl.startsWith('http')) {
      done.set(n, { qaStatus, shopifyProductUrl, at: s.created_at.toISOString() });
    }
  }
  return { running, done };
}

export type BatchSummary = {
  id: string;
  name: string;
  status: string;
  source: string;
  totalCount: number;
  completeCount: number;
  failedCount: number;
  reviewCount: number;
  concurrencyLimit: number;
  createdAt: string;
  createdBy: string | null;
};

function mapBatch(b: {
  id: string;
  name: string;
  status: string;
  source: string;
  total_count: number;
  complete_count: number;
  failed_count: number;
  review_count: number;
  concurrency_limit: number;
  created_at: Date;
  created_by?: { display_name: string } | null;
}): BatchSummary {
  return {
    id: b.id,
    name: b.name,
    status: b.status,
    source: b.source,
    totalCount: b.total_count,
    completeCount: b.complete_count,
    failedCount: b.failed_count,
    reviewCount: b.review_count,
    concurrencyLimit: b.concurrency_limit,
    createdAt: b.created_at.toISOString(),
    createdBy: b.created_by?.display_name ?? null,
  };
}

/**
 * Persist a validated batch as `ready` (the dispatcher that runs it is B3).
 * Rows that will not run are stored as `skipped` with their reason so the report survives.
 */
export async function createBatchFromReport(input: {
  name: string;
  source: string;
  rows: BatchValidatedRow[];
  createdByQaUserId: string;
  tenantId?: string;
  /** quick = paste test (≤5); full = CSV / large paste. */
  batchMode?: 'quick' | 'full';
  concurrencyLimit?: number;
}): Promise<BatchSummary> {
  const prisma = getPrisma();
  if (!prisma) throw new Error('DATABASE_URL not set');
  const tenantId = input.tenantId ?? DEFAULT_TENANT_ID;
  const batchId = crypto.randomUUID();
  const runnable = input.rows.filter((r) => r.willRun);
  const batchMode = input.batchMode === 'full' ? 'full' : 'quick';
  const concurrency_limit = resolveBatchConcurrencyLimit(input.concurrencyLimit, {
    mode: batchMode,
    willRun: runnable.length,
  });

  // Duplicates share normalized_url with their first copy; keep only one row per URL per batch.
  const seen = new Set<string>();
  const items: Prisma.BatchItemCreateManyInput[] = [];
  let position = 0;
  for (const r of input.rows) {
    if (r.status === 'duplicate' || seen.has(r.normalizedUrl)) continue;
    seen.add(r.normalizedUrl);
    position += 1;
    items.push({
      id: crypto.randomUUID(),
      batch_id: batchId,
      tenant_id: tenantId,
      position,
      product_url: r.url,
      normalized_url: r.normalizedUrl || r.url,
      // Effective audience for the dispatcher: user/CSV pick, or the confident page guess.
      audience_override: r.audienceResolved ?? r.audienceOverride,
      title_hint: r.titleHint ?? (r.peek?.title || null),
      rerun_requested: r.status === 'already_done' && r.willRun,
      status: r.willRun ? 'pending' : 'skipped',
      skip_reason: r.willRun ? null : r.reason ?? r.status,
      peek_json: r.peek ? (r.peek as unknown as Prisma.InputJsonValue) : undefined,
    });
  }

  const created = await prisma.$transaction(async (tx) => {
    const b = await tx.batch.create({
      data: {
        id: batchId,
        tenant_id: tenantId,
        created_by_qa_user_id: input.createdByQaUserId,
        name: input.name,
        status: 'ready',
        source: input.source,
        total_count: runnable.length,
        concurrency_limit,
      },
      include: { created_by: { select: { display_name: true } } },
    });
    if (items.length > 0) await tx.batchItem.createMany({ data: items });
    return b;
  });
  return mapBatch(created);
}

export async function listBatches(limit = 20, tenantId = DEFAULT_TENANT_ID): Promise<BatchSummary[]> {
  const prisma = getPrisma();
  if (!prisma) return [];
  const rows = await prisma.batch.findMany({
    where: { tenant_id: tenantId },
    orderBy: { created_at: 'desc' },
    take: Math.min(Math.max(limit, 1), 100),
    include: { created_by: { select: { display_name: true } } },
  });
  return rows.map(mapBatch);
}

export type BatchItemRow = {
  id: string;
  position: number;
  productUrl: string;
  status: string;
  skipReason: string | null;
  audienceOverride: string | null;
  titleHint: string | null;
  rerunRequested: boolean;
  jobId: string | null;
  errorMessage: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  peek: ProductPeek | null;
};

export async function getBatchWithItems(
  id: string,
  tenantId = DEFAULT_TENANT_ID,
): Promise<{ batch: BatchSummary; items: BatchItemRow[] } | null> {
  const prisma = getPrisma();
  if (!prisma) return null;
  const b = await prisma.batch.findFirst({
    where: { id, tenant_id: tenantId },
    include: {
      created_by: { select: { display_name: true } },
      items: { orderBy: { position: 'asc' }, include: { job: { select: { id: true, status: true } } } },
    },
  });
  if (!b) return null;
  return {
    batch: mapBatch(b),
    items: b.items.map((it) => ({
      id: it.id,
      position: it.position,
      productUrl: it.product_url,
      status: it.status,
      skipReason: it.skip_reason,
      audienceOverride: it.audience_override,
      titleHint: it.title_hint,
      rerunRequested: it.rerun_requested,
      jobId: it.job?.id ?? null,
      errorMessage: it.error_message,
      startedAt: it.started_at?.toISOString() ?? null,
      finishedAt: it.finished_at?.toISOString() ?? null,
      peek: (it.peek_json as unknown as ProductPeek | null) ?? null,
    })),
  };
}

export async function refreshBatchCountsById(batchId: string) {
  const prisma = getPrisma();
  if (!prisma) return;
  const fresh = await prisma.batchItem.findMany({
    where: { batch_id: batchId },
    select: { status: true },
  });
  const complete = fresh.filter((i) => i.status === 'complete').length;
  const failed = fresh.filter((i) => i.status === 'failed').length;
  const still = fresh.some((i) => ['pending', 'queued', 'running'].includes(i.status));
  const prev = await prisma.batch.findUnique({ where: { id: batchId }, select: { status: true } });
  await prisma.batch.update({
    where: { id: batchId },
    data: {
      complete_count: complete,
      failed_count: failed,
      status:
        prev?.status === 'cancelled'
          ? 'cancelled'
          : still
            ? 'running'
            : complete + failed > 0
              ? 'complete'
              : 'ready',
    },
  });
}

export async function refreshBatchCountsForJob(jobId: string) {
  const prisma = getPrisma();
  if (!prisma) return;
  const job = await prisma.productJob.findUnique({
    where: { id: jobId },
    select: { batch_item: { select: { batch_id: true } } },
  });
  const batchId = job?.batch_item?.batch_id;
  if (batchId) await refreshBatchCountsById(batchId);
}

/** Skip pending URLs and stop tracking in-flight ones (does not kill n8n). */
export async function cancelBatchRemaining(batchId: string, tenantId = DEFAULT_TENANT_ID) {
  const prisma = getPrisma();
  if (!prisma) throw new Error('DATABASE_URL not set');
  const batch = await prisma.batch.findFirst({
    where: { id: batchId, tenant_id: tenantId },
    include: {
      items: {
        where: { status: { in: ['pending', 'queued', 'running'] } },
        include: { job: true },
      },
    },
  });
  if (!batch) throw new Error('Batch not found');

  const cancelMsg =
    'Cancelled in portal — the engine may still be running. Use Refresh sheet when the row updates, then RETRY if needed.';

  for (const item of batch.items) {
    if (item.status === 'pending') {
      await prisma.batchItem.update({
        where: { id: item.id },
        data: { status: 'skipped', skip_reason: 'Batch cancelled', finished_at: new Date() },
      });
      continue;
    }
    if (item.job && (item.job.status === 'running' || item.job.status === 'queued')) {
      const { updateJobStatus } = await import('./jobs-pg');
      await updateJobStatus(item.job.id, 'failed', cancelMsg);
      const { markBatchItemForJobTerminal } = await import('./batch-item-terminal');
      await markBatchItemForJobTerminal(item.job.id, 'failed', cancelMsg);
    }
  }

  await prisma.batch.update({
    where: { id: batchId },
    data: { status: 'cancelled' },
  });
  await refreshBatchCountsById(batchId);
}

export async function deleteBatch(id: string, tenantId = DEFAULT_TENANT_ID): Promise<boolean> {
  const prisma = getPrisma();
  if (!prisma) return false;
  const b = await prisma.batch.findFirst({ where: { id, tenant_id: tenantId }, select: { status: true } });
  if (!b) return false;
  if (b.status === 'running') throw new Error('Cannot delete a running batch — pause or cancel it first');
  await prisma.batch.delete({ where: { id } });
  return true;
}
