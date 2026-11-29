#!/usr/bin/env npx tsx
import assert from 'node:assert/strict';
import {
  BATCH_QUICK_MAX,
  normalizePasteUrls,
  quickBatchConcurrencyLimit,
  resolveBatchConcurrencyLimit,
} from '../apps/portal/lib/batch-validate';

const a = 'https://www.everlane.com/products/f-tee-1';
const b = 'https://www.everlane.com/products/f-tee-2';

const multi = normalizePasteUrls(`${a} ${b}`, BATCH_QUICK_MAX);
assert.equal(multi.text.split('\n').length, 2);
assert.equal(multi.found, 2);

const dedupe = normalizePasteUrls(`${a}\n${a}`, BATCH_QUICK_MAX);
assert.equal(dedupe.text.split('\n').length, 1);
assert.equal(dedupe.deduped, 1);

const trim = normalizePasteUrls([a, b, 'https://x.com/1', 'https://x.com/2', 'https://x.com/3', 'https://x.com/4'].join('\n'), BATCH_QUICK_MAX);
assert.equal(trim.trimmed, 1);
assert.equal(trim.text.split('\n').length, BATCH_QUICK_MAX);

const aud = normalizePasteUrls(`${a}, women`, BATCH_QUICK_MAX);
assert.match(aud.text, /, women$/);

delete process.env.BATCH_QUICK_CONCURRENCY;
assert.equal(quickBatchConcurrencyLimit(), BATCH_QUICK_MAX);

assert.equal(resolveBatchConcurrencyLimit(4, { mode: 'quick', willRun: 5 }), 4);
assert.equal(resolveBatchConcurrencyLimit(9, { mode: 'quick', willRun: 5 }), 5);
assert.equal(resolveBatchConcurrencyLimit(1, { mode: 'quick', willRun: 5 }), 1);

console.log('test-batch-paste-normalize: OK');