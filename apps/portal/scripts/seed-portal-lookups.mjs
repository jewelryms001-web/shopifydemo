#!/usr/bin/env node
/**
 * Seed lookup_datasets from apps/portal/data (copied at prebuild from repo CSVs).
 * Must run with cwd = apps/portal so @prisma/client resolves from this package.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';

const portalRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.join(portalRoot, 'data');
const repoRoot = path.join(portalRoot, '..', '..');

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (c === '"' && next === '"') {
        field += '"';
        i++;
      } else if (c === '"') inQuotes = false;
      else field += c;
      continue;
    }
    if (c === '"') {
      inQuotes = true;
      continue;
    }
    if (c === ',') {
      row.push(field);
      field = '';
      continue;
    }
    if (c === '\n' || (c === '\r' && next === '\n')) {
      if (c === '\r') i++;
      row.push(field);
      field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
      continue;
    }
    if (c === '\r') continue;
    field += c;
  }
  row.push(field);
  if (row.length > 1 || row[0] !== '') rows.push(row);
  return rows;
}

function csvToRecords(text) {
  const grid = parseCsv(text);
  if (!grid.length) return [];
  const headers = grid[0].map((h) => h.trim());
  return grid.slice(1).map((cells) => {
    const rec = {};
    headers.forEach((h, i) => {
      rec[h] = (cells[i] ?? '').trim();
    });
    return rec;
  });
}

function readFileCandidates(dataName, repoRelPaths) {
  const tried = [];
  const dataPath = path.join(dataDir, dataName);
  tried.push(dataPath);
  if (fs.existsSync(dataPath)) return fs.readFileSync(dataPath, 'utf8');
  for (const rel of repoRelPaths) {
    const p = path.join(repoRoot, rel);
    tried.push(p);
    if (fs.existsSync(p)) return fs.readFileSync(p, 'utf8');
  }
  console.warn(`[lookups] seed: missing file (tried ${tried.join(', ')})`);
  return '';
}

function readCsvRecords(dataName, repoRel) {
  const text = readFileCandidates(dataName, [repoRel]);
  return text ? csvToRecords(text) : [];
}

function readTaxonomyKeywords() {
  const text = readFileCandidates('shopify-taxonomy-gids.json', ['lookup/shopify-taxonomy-gids.json']);
  if (!text) return {};
  try {
    const raw = JSON.parse(text);
    return raw.keywords && typeof raw.keywords === 'object' ? raw.keywords : {};
  } catch {
    return {};
  }
}

const datasets = [
  { id: 'vendor_domain', rows: readCsvRecords('lookup-vendor-domain-map.csv', 'lookup/lookup-vendor-domain-map.csv') },
  { id: 'product_type', rows: readCsvRecords('lookup-product-type-map.csv', 'lookup/lookup-product-type-map.csv') },
  { id: 'collection', rows: readCsvRecords('lookup-collection-map.csv', 'lookup/lookup-collection-map.csv') },
  { id: 'prompt_library', rows: readCsvRecords('sheet-prompt-library.csv', 'sheet-prompt-library.csv') },
  { id: 'variant_library', rows: readCsvRecords('sheet-variant-library.csv', 'sheet-variant-library.csv') },
  { id: 'taxonomy_keywords', rows: readTaxonomyKeywords() },
  { id: 'disclosure_library', rows: readCsvRecords('sheet-disclosure-library.csv', 'sheet-disclosure-library.csv') },
];

async function main() {
  if (!process.env.DATABASE_URL?.trim()) {
    console.error('DATABASE_URL is required');
    process.exit(1);
  }
  const empty = datasets.filter((d) =>
    Array.isArray(d.rows) ? d.rows.length === 0 : Object.keys(d.rows).length === 0,
  );
  if (empty.length === datasets.length) {
    console.error(
      '[lookups] seed: no CSV data found — run prebuild sync-lookup-data or deploy from monorepo root',
    );
    process.exit(1);
  }
  const prisma = new PrismaClient();
  for (const { id, rows } of datasets) {
    await prisma.lookupDataset.upsert({
      where: { id },
      create: { id, rows_json: rows },
      update: { rows_json: rows },
    });
    const count = Array.isArray(rows) ? rows.length : Object.keys(rows).length;
    console.log(`upserted ${id} (${count} entries)`);
  }
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});