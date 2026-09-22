import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import type { ProductRecord } from './product-types';

function resolveDataDir() {
  if (process.env.PORTAL_DB_DIR) return process.env.PORTAL_DB_DIR;
  // Vercel serverless: only /tmp is writable
  if (process.env.VERCEL) return path.join('/tmp', 'shopify-product-add-portal');
  return path.join(process.cwd(), 'data');
}

const DATA_DIR = resolveDataDir();
const DB_PATH = path.join(DATA_DIR, 'portal.db');

let db: Database.Database | null = null;

function ensureDb(): Database.Database {
  if (db) return db;
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  initSchema(db);
  seedIfEmpty(db);
  return db;
}

function initSchema(database: Database.Database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS credentials (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      connected INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS demo_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source_url TEXT NOT NULL,
      status TEXT NOT NULL,
      shopify_title TEXT,
      shopify_handle TEXT,
      shopify_price TEXT,
      shopify_vendor TEXT,
      shopify_image TEXT,
      qa_score INTEGER,
      variant_count INTEGER,
      draft_url TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_url TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

function seedIfEmpty(database: Database.Database) {
  const count = database.prepare('SELECT COUNT(*) as c FROM credentials').get() as { c: number };
  if (count.c > 0) return;

  const creds = [
    ['shopify', 'Shopify', 1, 1],
    ['google', 'Google Sheets', 1, 2],
    ['openai', 'OpenAI', 1, 3],
    ['photoroom', 'Photoroom', 1, 4],
    ['imgbb', 'ImgBB', 1, 5],
    ['browserless', 'Browserless', 0, 6],
  ];
  const ins = database.prepare(
    'INSERT INTO credentials (id, label, connected, sort_order) VALUES (?, ?, ?, ?)',
  );
  for (const row of creds) ins.run(...row);
}

export type CredentialRow = {
  id: string;
  label: string;
  connected: number;
  sort_order: number;
};

export type DemoRunRow = {
  id: number;
  source_url: string;
  status: string;
  shopify_title: string | null;
  shopify_handle: string | null;
  shopify_price: string | null;
  shopify_vendor: string | null;
  shopify_image: string | null;
  qa_score: number | null;
  variant_count: number | null;
  draft_url: string | null;
  created_at: string;
};

export type ProductRow = {
  id: number;
  product_url: string;
  payload_json: string;
  created_at: string;
};

export function getCredentials(): CredentialRow[] {
  return ensureDb()
    .prepare('SELECT * FROM credentials ORDER BY sort_order')
    .all() as CredentialRow[];
}

export function setCredentialConnected(id: string, connected: boolean) {
  ensureDb()
    .prepare('UPDATE credentials SET connected = ? WHERE id = ?')
    .run(connected ? 1 : 0, id);
}

export function getLatestDemoRun(): DemoRunRow | undefined {
  return ensureDb()
    .prepare('SELECT * FROM demo_runs ORDER BY id DESC LIMIT 1')
    .get() as DemoRunRow | undefined;
}

export function insertDemoRun(run: Omit<DemoRunRow, 'id' | 'created_at'>) {
  const r = ensureDb()
    .prepare(`
      INSERT INTO demo_runs (
        source_url, status, shopify_title, shopify_handle, shopify_price,
        shopify_vendor, shopify_image, qa_score, variant_count, draft_url
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      run.source_url,
      run.status,
      run.shopify_title,
      run.shopify_handle,
      run.shopify_price,
      run.shopify_vendor,
      run.shopify_image,
      run.qa_score,
      run.variant_count,
      run.draft_url,
    );
  return Number(r.lastInsertRowid);
}

export function getDemoRunById(id: number): DemoRunRow | undefined {
  return ensureDb().prepare('SELECT * FROM demo_runs WHERE id = ?').get(id) as DemoRunRow | undefined;
}

export function insertProduct(product: ProductRecord): number {
  const r = ensureDb()
    .prepare('INSERT INTO products (product_url, payload_json) VALUES (?, ?)')
    .run(product.productUrl, JSON.stringify(product));
  return Number(r.lastInsertRowid);
}

export function getLatestProduct(): ProductRecord | undefined {
  const row = ensureDb()
    .prepare('SELECT * FROM products ORDER BY id DESC LIMIT 1')
    .get() as ProductRow | undefined;
  if (!row) return undefined;
  try {
    return JSON.parse(row.payload_json) as ProductRecord;
  } catch {
    return undefined;
  }
}

export function getProductById(id: number): ProductRecord | undefined {
  const row = ensureDb().prepare('SELECT * FROM products WHERE id = ?').get(id) as ProductRow | undefined;
  if (!row) return undefined;
  try {
    return JSON.parse(row.payload_json) as ProductRecord;
  } catch {
    return undefined;
  }
}

/** For health checks / debugging deploy issues. */
export function dbDiagnostics() {
  return {
    dataDir: DATA_DIR,
    dbPath: DB_PATH,
    writable: fs.existsSync(DATA_DIR),
    vercel: Boolean(process.env.VERCEL),
  };
}
