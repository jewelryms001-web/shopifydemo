import type { ProductRecord } from './product-types';
import { getPrisma, postgresConfigured } from './prisma';

export type JobStatus = 'queued' | 'running' | 'complete' | 'failed';

export type ProductJob = {
  id: string;
  product_url: string;
  status: JobStatus;
  error_message: string | null;
  sheet_baseline_fp: string | null;
  qa_user_id: string | null;
  created_at: string;
  updated_at: string;
};

export { postgresConfigured };

const jobIncludeQa = {
  status: true,
  error_message: true,
  qa_user_id: true,
  created_at: true,
  updated_at: true,
  qa_user: { select: { id: true, display_name: true, email: true } },
  batch_item: {
    select: {
      batch_id: true,
      started_at: true,
      finished_at: true,
      batch: { select: { name: true } },
    },
  },
} as const;

function mapJob(row: {
  id: string;
  product_url: string;
  status: string;
  error_message: string | null;
  sheet_baseline_fp: string | null;
  qa_user_id: string | null;
  created_at: Date;
  updated_at: Date;
}): ProductJob {
  return {
    id: row.id,
    product_url: row.product_url,
    status: row.status as JobStatus,
    error_message: row.error_message,
    sheet_baseline_fp: row.sheet_baseline_fp,
    qa_user_id: row.qa_user_id,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}

export async function createJob(
  productUrl: string,
  qaUserId?: string | null,
  batchItemId?: string | null,
): Promise<ProductJob> {
  const prisma = getPrisma();
  if (!prisma) throw new Error('DATABASE_URL not set');
  const id = crypto.randomUUID();
  const row = await prisma.productJob.create({
    data: {
      id,
      product_url: productUrl,
      status: 'queued',
      qa_user_id: qaUserId || null,
      batch_item_id: batchItemId || null,
    },
  });
  return mapJob(row);
}

export async function updateJobStatus(
  id: string,
  status: JobStatus,
  errorMessage?: string | null,
) {
  const prisma = getPrisma();
  if (!prisma) throw new Error('DATABASE_URL not set');
  await prisma.productJob.update({
    where: { id },
    data: { status, error_message: errorMessage ?? null },
  });
}

export async function getJob(id: string): Promise<ProductJob | null> {
  const prisma = getPrisma();
  if (!prisma) return null;
  const row = await prisma.productJob.findUnique({ where: { id } });
  return row ? mapJob(row) : null;
}

/** Most recent job for a product URL (for reconcile after Stop waiting + n8n retry). */
export async function getLatestJobForProductUrl(
  productUrl: string,
): Promise<ProductJob | null> {
  const prisma = getPrisma();
  if (!prisma) return null;
  const { productUrlsMatch } = await import('./sheet-to-product');
  const rows = await prisma.productJob.findMany({
    orderBy: { created_at: 'desc' },
    take: 50,
  });
  for (const row of rows) {
    if (productUrlsMatch(row.product_url, productUrl)) return mapJob(row);
  }
  return null;
}

export async function updateJobSheetBaseline(id: string, fingerprint: string) {
  const prisma = getPrisma();
  if (!prisma) throw new Error('DATABASE_URL not set');
  await prisma.productJob.update({
    where: { id },
    data: { sheet_baseline_fp: fingerprint },
  });
}

export async function insertRunSnapshot(
  jobId: string,
  productUrl: string,
  product: ProductRecord,
) {
  const prisma = getPrisma();
  if (!prisma) return;
  await prisma.runSheetSnapshot.create({
    data: {
      id: crypto.randomUUID(),
      job_id: jobId,
      product_url: productUrl,
      payload_json: product as object,
    },
  });
}

function payloadToProduct(raw: unknown): ProductRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  return raw as ProductRecord;
}

export async function getRunSnapshotByJobId(
  jobId: string,
): Promise<ProductRecord | null> {
  const prisma = getPrisma();
  if (!prisma) return null;
  const row = await prisma.runSheetSnapshot.findFirst({
    where: { job_id: jobId },
    orderBy: { created_at: 'desc' },
  });
  if (!row) return null;
  return payloadToProduct(row.payload_json);
}

export type SnapshotListRow = {
  id: string;
  job_id: string;
  product_url: string;
  created_at: string;
  payload_json: ProductRecord | string;
  job_status: JobStatus | null;
  error_message: string | null;
  qa_user_id: string | null;
  qa_tester_name: string | null;
  batch_id: string | null;
  batch_name: string | null;
  job_created_at: string | null;
  job_updated_at: string | null;
  batch_started_at: string | null;
  batch_finished_at: string | null;
};

function mapSnapshotListRow(
  s: {
    id: string;
    job_id: string;
    product_url: string;
    created_at: Date;
    payload_json: unknown;
    job: {
      status: string;
      error_message: string | null;
      qa_user_id: string | null;
      created_at: Date;
      updated_at: Date;
      qa_user: { display_name: string } | null;
      batch_item?: {
        batch_id: string;
        started_at: Date | null;
        finished_at: Date | null;
        batch: { name: string } | null;
      } | null;
    } | null;
  },
): SnapshotListRow {
  return {
    id: s.id,
    job_id: s.job_id,
    product_url: s.product_url,
    created_at: s.created_at.toISOString(),
    payload_json: s.payload_json as ProductRecord,
    job_status: (s.job?.status as JobStatus) ?? null,
    error_message: s.job?.error_message ?? null,
    qa_user_id: s.job?.qa_user_id ?? null,
    qa_tester_name: s.job?.qa_user?.display_name ?? null,
    batch_id: s.job?.batch_item?.batch_id ?? null,
    batch_name: s.job?.batch_item?.batch?.name ?? null,
    job_created_at: s.job?.created_at?.toISOString() ?? null,
    job_updated_at: s.job?.updated_at?.toISOString() ?? null,
    batch_started_at: s.job?.batch_item?.started_at?.toISOString() ?? null,
    batch_finished_at: s.job?.batch_item?.finished_at?.toISOString() ?? null,
  };
}

export async function getRunSnapshotById(snapshotId: string): Promise<SnapshotListRow | null> {
  const prisma = getPrisma();
  if (!prisma) return null;
  const row = await prisma.runSheetSnapshot.findUnique({
    where: { id: snapshotId },
    include: { job: { select: jobIncludeQa } },
  });
  return row ? mapSnapshotListRow(row) : null;
}

/** Fetch recent snapshots (over-fetch before client-side analytics filters). */
export async function listRunSnapshots(
  limit = 50,
  productUrl?: string,
  fetchCap = 1000,
): Promise<SnapshotListRow[]> {
  return listRunSnapshotsBulk(Math.min(Math.max(fetchCap, limit), 1000), productUrl);
}

/** Postgres History bulk read for Quality export (latest-per-URL aggregation). */
export async function listRunSnapshotsBulk(
  maxRows = 3000,
  productUrl?: string,
): Promise<SnapshotListRow[]> {
  const prisma = getPrisma();
  if (!prisma) return [];
  const cap = Math.min(Math.max(maxRows, 1), 5000);
  const rows = await prisma.runSheetSnapshot.findMany({
    take: cap,
    orderBy: { created_at: 'desc' },
    where: productUrl?.trim()
      ? { product_url: { contains: productUrl.trim(), mode: 'insensitive' } }
      : undefined,
    include: { job: { select: jobIncludeQa } },
  });
  return rows.map(mapSnapshotListRow);
}

export async function countJobsByStatus(): Promise<{
  total: number;
  complete: number;
  failed: number;
  running: number;
  queued: number;
}> {
  const prisma = getPrisma();
  if (!prisma) {
    return { total: 0, complete: 0, failed: 0, running: 0, queued: 0 };
  }
  const [total, complete, failed, running, queued] = await Promise.all([
    prisma.productJob.count(),
    prisma.productJob.count({ where: { status: 'complete' } }),
    prisma.productJob.count({ where: { status: 'failed' } }),
    prisma.productJob.count({ where: { status: 'running' } }),
    prisma.productJob.count({ where: { status: 'queued' } }),
  ]);
  return { total, complete, failed, running, queued };
}

export async function countRunSnapshots(): Promise<number> {
  const prisma = getPrisma();
  if (!prisma) return 0;
  return prisma.runSheetSnapshot.count();
}

/** Jobs with no row in run_sheet_snapshots (History empty while Product runs succeeded). */
export async function countJobsWithoutSnapshot(): Promise<number> {
  const prisma = getPrisma();
  if (!prisma) return 0;
  const jobs = await prisma.productJob.findMany({
    select: { id: true },
    take: 2000,
  });
  if (jobs.length === 0) return 0;
  const snaps = await prisma.runSheetSnapshot.findMany({
    where: { job_id: { in: jobs.map((j) => j.id) } },
    select: { job_id: true },
    distinct: ['job_id'],
  });
  const withSnap = new Set(snaps.map((s) => s.job_id));
  return jobs.filter((j) => !withSnap.has(j.id)).length;
}

export type ProductJobRow = ProductJob;

export async function listJobsWithoutSnapshot(limit: number): Promise<ProductJobRow[]> {
  const prisma = getPrisma();
  if (!prisma) return [];
  const cap = Math.min(Math.max(limit, 1), 100);
  const jobs = await prisma.productJob.findMany({
    orderBy: { updated_at: 'desc' },
    take: cap * 4,
  });
  if (jobs.length === 0) return [];
  const ids = jobs.map((j) => j.id);
  const snaps = await prisma.runSheetSnapshot.findMany({
    where: { job_id: { in: ids } },
    select: { job_id: true },
    distinct: ['job_id'],
  });
  const withSnap = new Set(snaps.map((s) => s.job_id));
  return jobs.filter((j) => !withSnap.has(j.id)).slice(0, cap).map(mapJob);
}
