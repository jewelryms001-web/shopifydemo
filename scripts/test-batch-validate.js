#!/usr/bin/env node
/**
 * Lightweight tests for batch row selection (validate + batch route logic).
 * Does not execute n8n — copies core rules.
 */
const assert = require('assert');

function rowNum(row) {
  const n = row.row_number ?? row.__rowNumber ?? row.__row;
  const num = Number(n);
  return Number.isFinite(num) ? num : 999999;
}

function isExplicitBatchQueue(row) {
  const batch = String(row['Batch run'] || '').trim().toUpperCase();
  return batch === 'GO' || batch === 'RETRY';
}

function isRowDone(row) {
  const batch = String(row['Batch run'] || '').trim().toUpperCase();
  if (batch === 'DONE' || batch === 'SKIP') return true;
  const shopifyUrl = String(row['Shopify Product URL'] || '').trim();
  if (shopifyUrl) return true;
  const status = String(row['Status'] || '').trim().toUpperCase();
  if (['LIVE_DRAFT', 'PUBLISHED'].includes(status)) return true;
  if (isExplicitBatchQueue(row)) return false;
  const qa = String(row['QA Status'] || '').trim().toUpperCase();
  const score = Number(row['AI Score'] || 0);
  if ((qa === 'PASS' || qa === 'PASS_NO_IMAGE') && score >= 90) return true;
  return false;
}

// PASS≥90 but GO and no Shopify URL → still runnable (ImgBB retry case)
assert.strictEqual(
  isRowDone({ 'Batch run': 'GO', 'QA Status': 'PASS', 'AI Score': 92, 'Shopify Product URL': '' }),
  false,
);

// PASS≥90 without GO → skip
assert.strictEqual(
  isRowDone({ 'Batch run': '', 'QA Status': 'PASS', 'AI Score': 95 }),
  true,
);

// Batch route: only first GO row
const stamped = [
  { row_number: 2, 'Batch run': 'GO' },
  { row_number: 10, 'Batch run': 'GO' },
].sort((a, b) => rowNum(a) - rowNum(b));
const batchGoOnly = true;
const toEmit = batchGoOnly && stamped.length > 0 ? [stamped[0]] : stamped;
assert.strictEqual(toEmit[0].row_number, 2);

console.log('test-batch-validate: OK');
