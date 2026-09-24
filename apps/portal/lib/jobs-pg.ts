import { Pool } from 'pg';
import type { ProductRecord } from './product-types';

export type JobStatus = 'queued' | 'running' | 'complete' | 'failed';

export type ProductJob = {
  id: string;
  product_url: string;
  status: JobStatus;
  error_message: string | null;
  sheet_baseline_fp: string | null;
  created_at: string;
  updated_at: string;
};

let pool: Pool | null = null;

export function postgresConfigured() {
  return Boolean(process.env.DATABASE_URL);
}

function getPool() {
  if (!process.env.DATABASE_URL) return null;
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false },
      max: 3,
    });
  }
  return pool;
}

let schemaReady: Promise<void> | null = null;

async function ensureSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      const p = getPool();
      if (!p) return;
      await p.query(`
        CREATE TABLE IF NOT EXISTS product_jobs (
          id TEXT PRIMARY KEY,
          product_url TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'queued',
          error_message TEXT,
          sheet_baseline_fp TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS product_jobs_url_idx ON product_jobs (product_url);
        ALTER TABLE product_jobs ADD COLUMN IF NOT EXISTS sheet_baseline_fp TEXT;
        CREATE TABLE IF NOT EXISTS run_sheet_snapshots (
          id TEXT PRIMARY KEY,
          job_id TEXT NOT NULL,
          product_url TEXT NOT NULL,
          payload_json JSONB NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS run_sheet_snapshots_job_idx ON run_sheet_snapshots (job_id);
        CREATE INDEX IF NOT EXISTS run_sheet_snapshots_created_idx ON run_sheet_snapshots (created_at DESC);
      `);
    })();
  }
  await schemaReady;
}

export async function createJob(productUrl: string): Promise<ProductJob> {
  const p = getPool();
  if (!p) throw new Error('DATABASE_URL not set');
  await ensureSchema();
  const id = crypto.randomUUID();
  const r = await p.query(
    `INSERT INTO product_jobs (id, product_url, status) VALUES ($1, $2, 'queued')
     RETURNING id, product_url, status, error_message, sheet_baseline_fp, created_at, updated_at`,
    [id, productUrl],
  );
  return r.rows[0] as ProductJob;
}

export async function updateJobStatus(
  id: string,
  status: JobStatus,
  errorMessage?: string | null,
) {
  const p = getPool();
  if (!p) throw new Error('DATABASE_URL not set');
  await ensureSchema();
  await p.query(
    `UPDATE product_jobs SET status = $2, error_message = $3, updated_at = NOW() WHERE id = $1`,
    [id, status, errorMessage ?? null],
  );
}

export async function getJob(id: string): Promise<ProductJob | null> {
  const p = getPool();
  if (!p) return null;
  await ensureSchema();
  const r = await p.query(
    `SELECT id, product_url, status, error_message, sheet_baseline_fp, created_at, updated_at FROM product_jobs WHERE id = $1`,
    [id],
  );
  return (r.rows[0] as ProductJob) || null;
}

export async function updateJobSheetBaseline(id: string, fingerprint: string) {
  const p = getPool();
  if (!p) throw new Error('DATABASE_URL not set');
  await ensureSchema();
  await p.query(
    `UPDATE product_jobs SET sheet_baseline_fp = $2, updated_at = NOW() WHERE id = $1`,
    [id, fingerprint],
  );
}

export async function insertRunSnapshot(
  jobId: string,
  productUrl: string,
  product: ProductRecord,
) {
  const p = getPool();
  if (!p) return;
  await ensureSchema();
  const snapId = crypto.randomUUID();
  await p.query(
    `INSERT INTO run_sheet_snapshots (id, job_id, product_url, payload_json)
     VALUES ($1, $2, $3, $4::jsonb)`,
    [snapId, jobId, productUrl, JSON.stringify(product)],
  );
}

export async function getRunSnapshotByJobId(
  jobId: string,
): Promise<ProductRecord | null> {
  const p = getPool();
  if (!p) return null;
  await ensureSchema();
  const r = await p.query(
    `SELECT payload_json FROM run_sheet_snapshots WHERE job_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [jobId],
  );
  const row = r.rows[0] as { payload_json: ProductRecord | string } | undefined;
  if (!row) return null;
  if (typeof row.payload_json === 'string') {
    try {
      return JSON.parse(row.payload_json) as ProductRecord;
    } catch {
      return null;
    }
  }
  return row.payload_json as ProductRecord;
}

export type SnapshotListRow = {
  id: string;
  job_id: string;
  product_url: string;
  created_at: string;
  payload_json: ProductRecord | string;
  job_status: JobStatus | null;
  error_message: string | null;
};

export async function getRunSnapshotById(snapshotId: string): Promise<SnapshotListRow | null> {
  const p = getPool();
  if (!p) return null;
  await ensureSchema();
  const r = await p.query(
    `SELECT s.id, s.job_id, s.product_url, s.created_at, s.payload_json,
            j.status AS job_status, j.error_message
     FROM run_sheet_snapshots s
     LEFT JOIN product_jobs j ON j.id = s.job_id
     WHERE s.id = $1`,
    [snapshotId],
  );
  return (r.rows[0] as SnapshotListRow) || null;
}

export async function listRunSnapshots(limit = 50, productUrl?: string): Promise<SnapshotListRow[]> {
  const p = getPool();
  if (!p) return [];
  await ensureSchema();
  const cap = Math.min(Math.max(limit, 1), 200);
  if (productUrl?.trim()) {
    const r = await p.query(
      `SELECT s.id, s.job_id, s.product_url, s.created_at, s.payload_json,
              j.status AS job_status, j.error_message
       FROM run_sheet_snapshots s
       LEFT JOIN product_jobs j ON j.id = s.job_id
       WHERE s.product_url ILIKE $2
       ORDER BY s.created_at DESC
       LIMIT $1`,
      [cap, `%${productUrl.trim()}%`],
    );
    return r.rows as SnapshotListRow[];
  }
  const r = await p.query(
    `SELECT s.id, s.job_id, s.product_url, s.created_at, s.payload_json,
            j.status AS job_status, j.error_message
     FROM run_sheet_snapshots s
     LEFT JOIN product_jobs j ON j.id = s.job_id
     ORDER BY s.created_at DESC
     LIMIT $1`,
    [cap],
  );
  return r.rows as SnapshotListRow[];
}

export async function countJobsByStatus(): Promise<{ total: number; complete: number; failed: number }> {
  const p = getPool();
  if (!p) return { total: 0, complete: 0, failed: 0 };
  await ensureSchema();
  const r = await p.query(`
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE status = 'complete')::int AS complete,
      COUNT(*) FILTER (WHERE status = 'failed')::int AS failed
    FROM product_jobs
  `);
  const row = r.rows[0] as { total: number; complete: number; failed: number };
  return row;
}
