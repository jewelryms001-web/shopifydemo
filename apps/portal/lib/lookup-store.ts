import {
  LOOKUP_DATASET_IDS,
  LOOKUP_DATASET_LABELS,
  getLookupCacheSource,
  refreshLookupCache,
  type LookupDatasetId,
} from './lookup-enrich';
import { getPrisma, postgresConfigured } from './prisma';

const CSV_FALLBACK_FILES: Record<LookupDatasetId, string[]> = {
  vendor_domain: ['lookup-vendor-domain-map.csv', 'lookup/lookup-vendor-domain-map.csv'],
  product_type: ['lookup-product-type-map.csv', 'lookup/lookup-product-type-map.csv'],
  collection: ['lookup-collection-map.csv', 'lookup/lookup-collection-map.csv'],
  prompt_library: ['sheet-prompt-library.csv'],
  variant_library: ['sheet-variant-library.csv'],
  taxonomy_keywords: ['shopify-taxonomy-gids.json', 'lookup/shopify-taxonomy-gids.json'],
  disclosure_library: ['sheet-disclosure-library.csv'],
};

function isDatasetId(id: string): id is LookupDatasetId {
  return (LOOKUP_DATASET_IDS as readonly string[]).includes(id);
}

async function readCsvFallback(id: LookupDatasetId): Promise<unknown> {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { csvToRecords } = await import('./csv-parse');

  const candidates = [
    process.env.PORTAL_LOOKUP_DIR,
    path.join(process.cwd(), 'data'),
    path.join(process.cwd(), '..', '..', 'lookup'),
    path.join(process.cwd(), '..', '..'),
  ].filter(Boolean) as string[];

  if (id === 'taxonomy_keywords') {
    for (const base of candidates) {
      const p = path.join(base, 'shopify-taxonomy-gids.json');
      const alt = path.join(base, 'data', 'shopify-taxonomy-gids.json');
      const file = fs.existsSync(p) ? p : fs.existsSync(alt) ? alt : '';
      if (!file) continue;
      const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as { keywords?: Record<string, string> };
      return raw.keywords || {};
    }
    return {};
  }

  const fileNames = CSV_FALLBACK_FILES[id];
  for (const base of candidates) {
    for (const fileName of fileNames) {
      const p = path.join(base, fileName);
      const alt = path.join(base, 'data', path.basename(fileName));
      const file = fs.existsSync(p) ? p : fs.existsSync(alt) ? alt : '';
      if (!file) continue;
      return csvToRecords(fs.readFileSync(file, 'utf8'));
    }
  }
  return [];
}

function rowCount(data: unknown): number {
  if (Array.isArray(data)) return data.length;
  if (data && typeof data === 'object') return Object.keys(data).length;
  return 0;
}

export async function listLookupDatasetsSummary() {
  const prisma = getPrisma();
  const dbRows = prisma ? await prisma.lookupDataset.findMany() : [];
  const byId = Object.fromEntries(dbRows.map((r) => [r.id, r.rows_json]));

  const datasets = await Promise.all(
    LOOKUP_DATASET_IDS.map(async (id) => {
      let data: unknown = byId[id];
      let editable = Boolean(prisma && dbRows.some((r) => r.id === id));
      if (data === undefined) {
        data = await readCsvFallback(id);
        editable = Boolean(prisma);
      }
      return {
        id,
        label: LOOKUP_DATASET_LABELS[id],
        rowCount: rowCount(data),
        editable,
      };
    }),
  );

  return {
    datasets,
    lookupSource: getLookupCacheSource(),
    postgresConfigured: postgresConfigured(),
    seededInDb: dbRows.length > 0,
  };
}

function normalizeTaxonomyKeywords(rows: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (Array.isArray(rows)) {
    for (const r of rows) {
      if (!r || typeof r !== 'object') continue;
      const k = String((r as { keyword?: string }).keyword || '').trim().toLowerCase();
      const g = String((r as { gid?: string }).gid || '').trim();
      if (k && g) out[k] = g;
    }
    return out;
  }
  if (!rows || typeof rows !== 'object') return out;
  const raw = rows as Record<string, unknown>;
  if (raw.keywords && typeof raw.keywords === 'object' && !Array.isArray(raw.keywords)) {
    for (const [k, v] of Object.entries(raw.keywords as Record<string, string>)) {
      const key = String(k).trim().toLowerCase();
      const gid = String(v || '').trim();
      if (key && gid) out[key] = gid;
    }
    return out;
  }
  for (const [k, v] of Object.entries(raw)) {
    if (k === 'keywords') continue;
    const key = String(k).trim().toLowerCase();
    const gid = String(v || '').trim();
    if (key && gid && !Array.isArray(v) && typeof v !== 'object') out[key] = gid;
  }
  return out;
}

export async function getLookupDatasetRows(id: string) {
  if (!isDatasetId(id)) return null;
  const prisma = getPrisma();
  if (prisma) {
    const row = await prisma.lookupDataset.findUnique({ where: { id } });
    if (row) {
      if (id === 'taxonomy_keywords') {
        const keywords = normalizeTaxonomyKeywords(row.rows_json);
        if (Object.keys(keywords).length === 0) {
          return {
            id,
            rows: await readCsvFallback(id),
            source: 'csv' as const,
            editable: true,
          };
        }
        return { id, rows: keywords, source: 'db' as const, editable: true };
      }
      if (id === 'product_type' && Array.isArray(row.rows_json) && row.rows_json.length === 0) {
        return {
          id,
          rows: await readCsvFallback(id),
          source: 'csv' as const,
          editable: true,
        };
      }
      return { id, rows: row.rows_json, source: 'db' as const, editable: true };
    }
  }
  return {
    id,
    rows: await readCsvFallback(id),
    source: 'csv' as const,
    editable: Boolean(prisma),
  };
}

export async function saveLookupDatasetRows(id: string, rows: unknown) {
  if (!isDatasetId(id)) throw new Error('Unknown lookup dataset');
  const prisma = getPrisma();
  if (!prisma) throw new Error('Postgres not configured — cannot save lookups');
  if (id === 'taxonomy_keywords') {
    if (!rows || typeof rows !== 'object' || Array.isArray(rows)) {
      throw new Error('taxonomy_keywords must be a JSON object');
    }
  } else if (!Array.isArray(rows)) {
    throw new Error('Dataset rows must be a JSON array');
  }

  await prisma.lookupDataset.upsert({
    where: { id },
    create: { id, rows_json: rows as object },
    update: { rows_json: rows as object },
  });
  await refreshLookupCache(true);
}
