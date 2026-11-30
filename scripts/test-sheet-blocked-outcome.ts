import assert from 'node:assert/strict';
import {
  isSheetRowQaFailed,
  isSheetRowQaFailedForJob,
  isSheetRowScrapeBlocked,
  sheetRowFingerprint,
  sheetRowQaFailureMessage,
} from '../apps/portal/lib/sheet-to-product';

const baseline = sheetRowFingerprint({
  'Product URL': 'https://example.com/p',
  Vendor: 'Everlane',
});

const blockedRow = {
  'Product URL':
    'https://www.saksfifthavenue.com/product/loveshackfancy-rylan-embellished-pullover-sweater-0400027577150.html',
  'Scrape Status': 'SCRAPED_NO_IMAGE',
  'QA Status': 'BLOCKED_NO_IMAGE',
  Status: 'NEEDS_IMAGE',
  'QA Issues':
    'No product image found. Paste a direct image URL in Product image URL column, or re-scrape.',
  Vendor: 'Saks',
};

assert.equal(isSheetRowScrapeBlocked(blockedRow), true);
assert.equal(isSheetRowQaFailed(blockedRow), true);
assert.equal(isSheetRowQaFailedForJob(blockedRow, baseline), true);
assert.match(
  sheetRowQaFailureMessage(blockedRow),
  /Run stopped|BLOCKED_NO_IMAGE|No product image/i,
);

const passRow = { ...blockedRow, 'QA Status': 'PASS', 'Scrape Status': 'SCRAPED' };
assert.equal(isSheetRowQaFailed(passRow), false);

console.log('test-sheet-blocked-outcome: ok');