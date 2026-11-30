#!/usr/bin/env npx tsx
import assert from 'node:assert/strict';
import {
  buildFailedRunsExport,
  classifyIssueType,
  pickLatestSnapshotPerUrl,
} from '../apps/portal/lib/failed-runs-export';
import type { SnapshotListRow } from '../apps/portal/lib/jobs-pg';
import type { ProductRecord } from '../apps/portal/lib/product-types';
import { normalizeProductUrl } from '../apps/portal/lib/sheet-to-product';

function mockSnapshot(
  id: string,
  url: string,
  createdAt: string,
  partial: Partial<ProductRecord>,
): SnapshotListRow {
  const base: ProductRecord = {
    productUrl: url,
    forceBrowser: false,
    vendor: 'Everlane',
    productCategory: 'Women > Tops > T-Shirt',
    variantProfile: 'clothing_alpha',
    variantPresetId: 'uk-tees',
    option1Name: 'Size',
    option1Values: 'S,M',
    option2Name: '',
    option2Values: '',
    option3Name: '',
    option3Values: '',
    collection: 'womens-tees',
    title: 'Generic Long Sleeve Tee',
    description: '<p>Soft jersey tee.</p>',
    productImageUrl: '',
    competitorPrice: '35',
    competitorCurrency: 'USD',
    sizes: 'S,M',
    colors: 'Blue',
    lengths: '',
    scrapedVariants: '[]',
    variantBuildSource: '',
    variantBuildCount: null,
    scrapedVariantRowCount: 0,
    portalPresetComboCount: 0,
    variantBuildSummary: '',
    portalVariantPresetSnapshot: null,
    price: '35',
    sku: 'x',
    inventoryQuantity: '5',
    promptId: 'womens-tee-qa90',
    status: '',
    tags: '',
    seoTitle: '',
    seoDescription: '',
    imageAlt: '',
    shopifyCategory: '',
    disclosurePresetId: '',
    disclosures: '',
    scrapeStatus: 'SCRAPED',
    scrapeMethod: '',
    sourceProductUrl: url,
    sourceTitle: 'The Luxe Rib Henley | Cashmere Blue',
    sourceDescription: 'Henley with button placket.',
    qaStatus: 'FAIL',
    aiScore: 85,
    overlapPercent: 18,
    qaIssues: 'Description lacks henley detail',
    urlHandle: '',
    generatedFrontUrl: '',
    generatedBackUrl: '',
    generatedMaterialUrl: '',
    imageViewsStatus: '',
    modelFaceId: '',
    generatedImageUrl: '',
    shopifyImageUrl: '',
    shopifyProductUrl: '',
    batchRun: '',
    ...partial,
  };
  return {
    id,
    job_id: `job-${id}`,
    product_url: url,
    created_at: createdAt,
    payload_json: base,
    job_status: 'complete',
    error_message: null,
    qa_user_id: null,
    qa_tester_name: null,
    batch_id: null,
    batch_name: null,
    job_created_at: createdAt,
    job_updated_at: createdAt,
    batch_started_at: null,
    batch_finished_at: null,
  };
}

const henleyA = mockSnapshot(
  's1',
  'https://www.everlane.com/products/f-t-prb-hnly-ls-blu',
  '2026-01-10T12:00:00.000Z',
  {},
);
const henleyB = mockSnapshot(
  's2',
  'https://www.everlane.com/products/f-t-prb-hnly-ls-wine',
  '2026-01-11T12:00:00.000Z',
  { sourceTitle: 'The Luxe Rib Henley | Deep Plum' },
);
const henleyAOldFail = mockSnapshot(
  's0',
  'https://www.everlane.com/products/f-t-prb-hnly-ls-blu',
  '2026-01-01T12:00:00.000Z',
  { qaStatus: 'FAIL_COPY', overlapPercent: 60 },
);
const jeansPass = mockSnapshot(
  's3',
  'https://www.fashionnova.com/products/essential-straight-rigid-jean',
  '2026-01-12T12:00:00.000Z',
  {
    vendor: 'Fashion Nova',
    productCategory: 'Men > Jeans > Straight',
    variantPresetId: 'uk-jeans',
    collection: 'mens-pants',
    promptId: 'mens-jeans-qa90',
    title: "Men's Slim Vintage Wash Jeans",
    sourceTitle: 'Essential Straight Rigid Jean',
    qaStatus: 'PASS',
    aiScore: 90,
    qaIssues: 'Category set',
  },
);

assert.equal(
  classifyIssueType({
    qaStatus: 'FAIL',
    qaIssues: 'henley',
    overlapPercent: 10,
    promptId: 'womens-tee-qa90',
    sourceTitle: 'Luxe Rib Henley',
    generatedTitle: 'Long Sleeve Tee',
    sourceDescription: '',
    scrapedVariants: '[]',
    scrapeStatus: 'SCRAPED',
  }).issueType,
  'KMS_ROUTE',
);

const latest = pickLatestSnapshotPerUrl([henleyA, henleyAOldFail, jeansPass]);
assert.equal(latest.size, 2);
assert.equal(
  latest.get(normalizeProductUrl('https://www.everlane.com/products/f-t-prb-hnly-ls-blu'))?.id,
  's1',
);

const henleyAPass = mockSnapshot(
  's1-pass',
  'https://www.everlane.com/products/f-t-prb-hnly-ls-blu',
  '2026-01-15T12:00:00.000Z',
  { qaStatus: 'PASS', aiScore: 92, qaIssues: 'OK' },
);

const exportData = buildFailedRunsExport([jeansPass, henleyB, henleyAPass, henleyAOldFail]);
assert.equal(exportData.uniqueUrls, 3);
assert.equal(exportData.currentFailureCount, 1);
assert.ok(exportData.clusters.some((c) => c.count === 1 && c.promptId === 'womens-tee-qa90'));
assert.equal(exportData.recentlyCleared.length, 1);
assert.equal(exportData.recentlyCleared[0]!.failedSnapshotId, 's0');
assert.equal(exportData.recentlyCleared[0]!.passedSnapshotId, 's1-pass');

console.log('test-failed-runs-export: ok');