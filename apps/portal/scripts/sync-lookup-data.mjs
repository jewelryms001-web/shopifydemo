#!/usr/bin/env node
/**
 * Copy repo lookup + prompt CSVs into apps/portal/data for Render (rootDir: apps/portal).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const portalRoot = path.join(here, '..');
const repoRoot = path.join(portalRoot, '..', '..');
const dest = path.join(portalRoot, 'data');

const files = [
  ['lookup/lookup-vendor-domain-map.csv', 'lookup-vendor-domain-map.csv'],
  ['lookup/lookup-product-type-map.csv', 'lookup-product-type-map.csv'],
  ['lookup/lookup-collection-map.csv', 'lookup-collection-map.csv'],
  ['sheet-prompt-library.csv', 'sheet-prompt-library.csv'],
  ['sheet-disclosure-library.csv', 'sheet-disclosure-library.csv'],
  ['sheet-variant-library.csv', 'sheet-variant-library.csv'],
  ['lookup/shopify-taxonomy-gids.json', 'shopify-taxonomy-gids.json'],
  ['lookup/taxonomy-apparel-leaves.json', 'taxonomy-apparel-leaves.json'],
];

fs.mkdirSync(dest, { recursive: true });
for (const [srcRel, name] of files) {
  const src = path.join(repoRoot, srcRel);
  if (!fs.existsSync(src)) {
    console.warn('skip (missing):', src);
    continue;
  }
  fs.copyFileSync(src, path.join(dest, name));
  console.log('copied', name);
}
