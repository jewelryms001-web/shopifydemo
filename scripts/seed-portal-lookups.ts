#!/usr/bin/env npx tsx
/**
 * Seed lookup_datasets from repo CSV/JSON.
 * Run: cd apps/portal && npm run db:seed-lookups
 * (Production uses apps/portal/scripts/seed-portal-lookups.mjs — local dev may use this tsx entry.)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import { csvToRecords } from '../apps/portal/lib/csv-parse';

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function readCsv(relPath: string): Record<string, string>[] {
  const filePath = path.join(repoRoot, relPath);
  if (!fs.existsSync(filePath)) return [];
  return csvToRecords(fs.readFileSync(filePath, 'utf8'));
}

function readTaxonomyKeywords(): Record<string, string> {
  const filePath = path.join(repoRoot, 'lookup/shopify-taxonomy-gids.json');
  if (!fs.existsSync(filePath)) return {};
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as {
    keywords?: Record<string, string>;
  };
  return raw.keywords || {};
}

const datasets = [
  { id: 'vendor_domain', rows: readCsv('lookup/lookup-vendor-domain-map.csv') },
  { id: 'product_type', rows: readCsv('lookup/lookup-product-type-map.csv') },
  { id: 'collection', rows: readCsv('lookup/lookup-collection-map.csv') },
  { id: 'prompt_library', rows: readCsv('sheet-prompt-library.csv') },
  { id: 'variant_library', rows: readCsv('sheet-variant-library.csv') },
  { id: 'taxonomy_keywords', rows: readTaxonomyKeywords() },
  { id: 'disclosure_library', rows: readCsv('sheet-disclosure-library.csv') },
];

async function main() {
  if (!process.env.DATABASE_URL?.trim()) {
    console.error('DATABASE_URL is required');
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
