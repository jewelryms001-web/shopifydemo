import {
  resolveGeneratedFrontUrl,
  resolveImageViewsStatus,
  SHEET_COL_GENERATED_IMAGE,
} from './image-views';
import type { ProductRecord } from './product-types';
import { describeTaxonomyGid } from './taxonomy-suggest';
import { EMPTY_PRODUCT } from './product-types';
import { enrichProductVariantProvenance } from './variant-source';
import { resolveVendorFromUrl } from './lookup-enrich';
import { normalizeProductUrl, productUrlsMatch } from './normalize-product-url';

export { normalizeProductUrl, productUrlsMatch };

/** Map Google Sheet header row → ProductRecord (same columns as sheet-products.csv). */
/** Fill gaps in a saved snapshot from the live sheet (e.g. Shopify URL written after early snapshot). */
export function mergeProductFromLiveSheet(
  base: ProductRecord | null | undefined,
  live: ProductRecord | null | undefined,
): ProductRecord | null {
  if (!base && !live) return null;
  if (!base) return live ?? null;
  if (!live) return base;
  const out: ProductRecord = { ...base };
  if (
    !String(out.shopifyProductUrl || '').startsWith('http') &&
    String(live.shopifyProductUrl || '').startsWith('http')
  ) {
    out.shopifyProductUrl = live.shopifyProductUrl;
  }
  if (!String(out.shopifyImageUrl || '').trim() && live.shopifyImageUrl) {
    out.shopifyImageUrl = live.shopifyImageUrl;
  }
  if (!String(out.scrapeMethod || '').trim() && live.scrapeMethod) {
    out.scrapeMethod = live.scrapeMethod;
  }
  if (!String(out.urlHandle || '').trim() && live.urlHandle) {
    out.urlHandle = live.urlHandle;
  }
  for (const key of [
    'generatedFrontUrl',
    'generatedBackUrl',
    'generatedMaterialUrl',
    'imageViewsStatus',
    'modelFaceId',
    'generatedImageUrl',
  ] as const) {
    if (!String(out[key] || '').trim() && live[key]) out[key] = live[key];
  }
  if (out.status === 'DRAFT' && live.status) out.status = live.status;
  if (!String(out.vendor || '').trim() && live.vendor) out.vendor = live.vendor;
  return out;
}

export function mapSheetRowToProduct(
  row: Record<string, string>,
  productUrl: string,
): ProductRecord {
  const g = (key: string) => String(row[key] ?? '').trim();
  const num = (key: string) => {
    const v = g(key);
    if (!v) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };

  const urlForRow = g('Product URL') || productUrl;
  let vendor = g('Vendor');
  if (!vendor && urlForRow.startsWith('http')) {
    vendor = resolveVendorFromUrl(urlForRow);
  }

  const out: ProductRecord = {
    ...EMPTY_PRODUCT,
    productUrl: urlForRow,
    forceBrowser: /^true|yes|1$/i.test(g('Force browser')),
    vendor,
    productCategory: g('Type') || g('Product category') || g('Type (Product category)'),
    variantProfile: g('Variant profile') || EMPTY_PRODUCT.variantProfile,
    variantPresetId: g('Variant preset ID') || EMPTY_PRODUCT.variantPresetId,
    option1Name: g('Option 1 name') || EMPTY_PRODUCT.option1Name,
    option1Values: g('Option 1 values'),
    option2Name: g('Option 2 name') || EMPTY_PRODUCT.option2Name,
    option2Values: g('Option 2 values'),
    option3Name: g('Option 3 name'),
    option3Values: g('Option 3 values'),
    collection: g('Collection'),
    title: g('Title'),
    description: g('Description'),
    productImageUrl: g('Product image URL'),
    competitorPrice: g('Competitor price'),
    competitorCurrency: g('Competitor currency') || 'USD',
    sizes: g('Sizes'),
    colors: g('Colors'),
    lengths: g('Lengths'),
    scrapedVariants: g('Scraped variants') || '[]',
    variantBuildSource: g('Variant build source'),
    variantBuildCount: (() => {
      const v = g('Variant build count');
      if (!v) return null;
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    })(),
    price: g('Price'),
    sku: g('SKU'),
    inventoryQuantity: g('Inventory quantity') || '1',
    promptId: g('Prompt ID'),
    status: g('Status') || EMPTY_PRODUCT.status,
    tags: g('Tags'),
    seoTitle: g('SEO title'),
    seoDescription: g('SEO description'),
    imageAlt: g('Image alt text'),
    shopifyCategory: g('Shopify Category') || g('Product category'),
    disclosurePresetId: g('Disclosure preset ID'),
    disclosures: g('Disclosures'),
    scrapeStatus: g('Scrape Status'),
    scrapeMethod: g('Scrape method'),
    sourceProductUrl: g('Source Product URL'),
    sourceTitle: g('Source Title'),
    sourceDescription: g('Source Description'),
    qaStatus: g('QA Status'),
    aiScore: num('AI Score'),
    overlapPercent: num('Overlap %'),
    qaIssues: g('QA Issues'),
    urlHandle: g('URL handle'),
    generatedFrontUrl: g('Generated Front URL') || resolveGeneratedFrontUrl(row as Record<string, string>),
    generatedBackUrl: g('Generated Back URL'),
    generatedMaterialUrl: g('Generated Material URL'),
    imageViewsStatus: resolveImageViewsStatus(row),
    modelFaceId: g('Model face ID'),
    generatedImageUrl:
      g('Generated Image URL') || resolveGeneratedFrontUrl(row),
    shopifyImageUrl: g('Shopify Image URL'),
    shopifyProductUrl: g('Shopify Product URL'),
    taxonomyCategoryGid: (() => {
      const shopifyCat = g('Shopify Category');
      if (shopifyCat.startsWith('gid://shopify/TaxonomyCategory/')) return shopifyCat;
      const qa = g('QA Issues');
      const m = qa.match(/gid:\/\/shopify\/TaxonomyCategory\/[^\s'",]+/);
      return m ? m[0] : '';
    })(),
    taxonomyCategoryName: '',
    taxonomyCategoryPath: '',
  };
  const taxMeta = describeTaxonomyGid(out.taxonomyCategoryGid);
  if (taxMeta) {
    out.taxonomyCategoryName = taxMeta.name;
    out.taxonomyCategoryPath = taxMeta.fullName;
  }
  return enrichProductVariantProvenance(out);
}

/** Google Sheets may return `=https://…` when valueRenderOption is FORMULA. */
export function normalizeSheetCellUrl(value: string) {
  let v = String(value ?? '').trim();
  if (v.startsWith('=')) v = v.slice(1).trim();
  return v;
}


/** Fields used to detect sheet changes after portal RETRY prep (avoids stale “complete”). */
export const SHEET_PROGRESS_FINGERPRINT_KEYS = [
  'Scrape Status',
  'Title',
  'QA Status',
  'Shopify Product URL',
  'Batch run',
  'Generated Front URL',
  'Generated Back URL',
  'Generated Material URL',
  'Image views status',
  SHEET_COL_GENERATED_IMAGE,
] as const;

export function sheetRowFingerprint(row: Record<string, string>) {
  return SHEET_PROGRESS_FINGERPRINT_KEYS.map((k) => {
    if (k === 'Shopify Product URL') return normalizeSheetCellUrl(row[k] || '');
    return String(row[k] ?? '').trim();
  }).join('\u001f');
}

/**
 * Terminal row for this portal Run — must differ from baseline captured right after sheet prep.
 */
function fingerprintChanged(
  row: Record<string, string>,
  baselineFingerprint: string | null | undefined,
) {
  if (!baselineFingerprint) return true;
  return sheetRowFingerprint(row) !== baselineFingerprint;
}

export function isSheetRowCompleteForJob(
  row: Record<string, string>,
  baselineFingerprint: string | null | undefined,
) {
  if (!isSheetRowComplete(row)) return false;
  return fingerprintChanged(row, baselineFingerprint);
}

function sheetProductImageUsable(url: string): boolean {
  const u = String(url || '').trim();
  if (!u.startsWith('http')) return false;
  if (/\.html(?:\?|$|#)/i.test(u)) return false;
  return true;
}

const SCRAPE_NO_IMAGE_STATUSES = new Set([
  'SCRAPED_NO_IMAGE',
  'NEEDS_BROWSER',
  'BLOCKED',
  'BLOCKED_NO_IMAGE',
]);

/** Scrape could not provide a product image (bot wall, thin HTML, manual fix needed). */
export function isSheetRowScrapeBlocked(row: Record<string, string>): boolean {
  const qa = String(row['QA Status'] || '').trim().toUpperCase();
  if (qa.startsWith('BLOCKED')) return true;

  const rowStatus = String(row['Status'] || '').trim().toUpperCase();
  if (rowStatus === 'NEEDS_IMAGE' || rowStatus === 'NEEDS_BROWSER') return true;

  const scrape = String(row['Scrape Status'] || '').trim().toUpperCase();
  if (!SCRAPE_NO_IMAGE_STATUSES.has(scrape)) return false;

  return !sheetProductImageUsable(row['Product image URL'] || '');
}

/** n8n QA node wrote FAIL, FAIL_COPY, BLOCKED_*, etc. — pipeline stopped without Shopify. */
export function isSheetRowQaFailed(row: Record<string, string>) {
  const qa = String(row['QA Status'] || '').trim().toUpperCase();
  if (!qa || qa === 'PASS' || qa === 'PASS_NO_IMAGE') return false;
  if (qa.startsWith('BLOCKED')) return true;
  return qa.startsWith('FAIL');
}

/** QA / scrape blocked — treat as finished Run (not “still processing”). */
export function isSheetRowQaFailedForJob(
  row: Record<string, string>,
  baselineFingerprint: string | null | undefined,
) {
  if (!isSheetRowQaFailed(row)) return false;

  if (isSheetRowScrapeBlocked(row)) {
    return fingerprintChanged(row, baselineFingerprint);
  }

  const hasPipelineOutput = Boolean(
    String(row['Title'] || '').trim() && String(row['Scrape Status'] || '').trim(),
  );
  if (!hasPipelineOutput) return false;
  return fingerprintChanged(row, baselineFingerprint);
}

export function sheetRowQaFailureMessage(row: Record<string, string>) {
  const qa = String(row['QA Status'] || '').trim();
  const issues = String(row['QA Issues'] || row['QA issues'] || '').trim();
  const score = String(row['AI Score'] || '').trim();
  const scrape = String(row['Scrape Status'] || '').trim();

  if (isSheetRowScrapeBlocked(row)) {
    const parts = [`Run stopped — ${qa || scrape || 'no product image'}`];
    if (issues) parts.push(issues.slice(0, 280));
    else if (scrape === 'SCRAPED_NO_IMAGE' || scrape === 'NEEDS_BROWSER') {
      parts.push(
        'No product image found. Paste a direct image URL on the row, enable Force browser and RETRY, or use another URL.',
      );
    }
    return parts.join(' — ');
  }

  const parts = [`QA ${qa || 'FAIL'}`];
  if (score) parts.push(`score ${score}`);
  if (issues) parts.push(issues.slice(0, 280));
  return parts.join(' — ');
}

export type SheetRowJobOutcome = 'running' | 'success' | 'qa_failed';

export function sheetRowOutcomeForJob(
  row: Record<string, string>,
  baselineFingerprint: string | null | undefined,
): SheetRowJobOutcome {
  if (isSheetRowCompleteForJob(row, baselineFingerprint)) return 'success';
  if (isSheetRowQaFailedForJob(row, baselineFingerprint)) return 'qa_failed';
  return 'running';
}

/** True when QA passed but Shopify draft URL is not on the sheet yet (n8n still running). */
export function isSheetRowWaitingForShopify(row: Record<string, string>) {
  const shopifyUrl = normalizeSheetCellUrl(row['Shopify Product URL'] || '');
  if (shopifyUrl.startsWith('http')) return false;
  const qa = String(row['QA Status'] || '').trim().toUpperCase();
  if (qa !== 'PASS' && qa !== 'PASS_NO_IMAGE') return false;
  return Boolean(String(row['Title'] || '').trim() && String(row['Scrape Status'] || '').trim());
}

/**
 * Portal Run is terminal when n8n sets Batch run = DONE (not on early draft URL alone).
 * Gateway mannequin (Image views status READY) also requires a Shopify CDN image URL on the sheet.
 */
function sheetRowCompleteViewsOk(row: Record<string, string>) {
  const viewsStatus = String(row['Image views status'] || '').trim().toUpperCase();
  if (viewsStatus === 'READY') {
    const shopifyImg = String(row['Shopify Image URL'] || '').trim().toLowerCase();
    if (!shopifyImg.includes('cdn.shopify.com')) return false;
  }
  return true;
}

export function isSheetRowComplete(row: Record<string, string>) {
  const batch = String(row['Batch run'] || '').trim().toUpperCase();
  if (batch === 'DONE') return sheetRowCompleteViewsOk(row);

  const status = String(row['Status'] || '').trim().toUpperCase();
  const shopifyUrl = normalizeSheetCellUrl(row['Shopify Product URL'] || '');
  const qa = String(row['QA Status'] || '').trim().toUpperCase();
  if (
    status === 'LIVE_DRAFT' &&
    shopifyUrl.startsWith('http') &&
    (qa === 'PASS' || qa === 'PASS_NO_IMAGE')
  ) {
    return sheetRowCompleteViewsOk(row);
  }
  return false;
}

/** Enough sheet data to show a live preview while n8n is still running. */
export function isSheetRowPreviewable(row: Record<string, string>) {
  if (isSheetRowComplete(row)) return true;
  const title = String(row['Title'] || '').trim();
  const scrape = String(row['Scrape Status'] || '').trim();
  const shopify = normalizeSheetCellUrl(row['Shopify Product URL'] || '');
  if (shopify.startsWith('http')) return true;
  if (title && scrape) return true;
  const qa = String(row['QA Status'] || '').trim().toUpperCase();
  if (title && (qa === 'PASS' || qa.startsWith('FAIL'))) return true;
  if (scrape && isSheetRowScrapeBlocked(row)) return true;
  return false;
}
