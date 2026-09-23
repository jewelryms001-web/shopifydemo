import { Pool } from 'pg';

export type JobStatus = 'queued' | 'running' | 'complete' | 'failed';

export type ProductJob = {
  id: string;
  product_url: string;
  status: JobStatus;
  error_message: string | null;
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
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS product_jobs_url_idx ON product_jobs (product_url);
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
     RETURNING id, product_url, status, error_message, created_at, updated_at`,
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
    `SELECT id, product_url, status, error_message, created_at, updated_at FROM product_jobs WHERE id = $1`,
    [id],
  );
  return (r.rows[0] as ProductJob) || null;
}
