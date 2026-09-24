import type { ProductRecord } from './product-types';
import { EMPTY_PRODUCT } from './product-types';

/** Map Google Sheet header row → ProductRecord (same columns as sheet-products.csv). */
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

  return {
    ...EMPTY_PRODUCT,
    productUrl: g('Product URL') || productUrl,
    forceBrowser: /^true|yes|1$/i.test(g('Force browser')),
    vendor: g('Vendor'),
    productCategory: g('Product category'),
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
    generatedImageUrl: g('Generated Image URL'),
    shopifyImageUrl: g('Shopify Image URL'),
    shopifyProductUrl: g('Shopify Product URL'),
  };
}

export function normalizeProductUrl(url: string) {
  try {
    const u = new URL(url.trim());
    u.hash = '';
    return u.href.replace(/\/$/, '');
  } catch {
    return url.trim().replace(/\/$/, '');
  }
}

/** Google Sheets may return `=https://…` when valueRenderOption is FORMULA. */
export function normalizeSheetCellUrl(value: string) {
  let v = String(value ?? '').trim();
  if (v.startsWith('=')) v = v.slice(1).trim();
  return v;
}

export function productUrlsMatch(a: string, b: string) {
  const na = normalizeProductUrl(a);
  const nb = normalizeProductUrl(b);
  if (na === nb) return true;
  try {
    const ua = new URL(na);
    const ub = new URL(nb);
    ua.hash = '';
    ub.hash = '';
    ua.search = '';
    ub.search = '';
    if (ua.href.replace(/\/$/, '') === ub.href.replace(/\/$/, '')) return true;
  } catch {
    /* ignore */
  }
  return false;
}

/** Fields used to detect sheet changes after portal RETRY prep (avoids stale “complete”). */
export const SHEET_PROGRESS_FINGERPRINT_KEYS = [
  'Scrape Status',
  'Title',
  'QA Status',
  'Shopify Product URL',
  'Batch run',
  'Generated Image URL',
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

/** n8n QA node wrote FAIL, FAIL_COPY, etc. — pipeline stopped without Shopify. */
export function isSheetRowQaFailed(row: Record<string, string>) {
  const qa = String(row['QA Status'] || '').trim().toUpperCase();
  if (!qa || qa === 'PASS') return false;
  return qa.startsWith('FAIL');
}

/** QA failed after scrape + copy — treat as finished Run (not “still processing”). */
export function isSheetRowQaFailedForJob(
  row: Record<string, string>,
  baselineFingerprint: string | null | undefined,
) {
  if (!isSheetRowQaFailed(row)) return false;
  const hasPipelineOutput = Boolean(
    String(row['Title'] || '').trim() && String(row['Scrape Status'] || '').trim(),
  );
  if (!hasPipelineOutput) return false;
  return fingerprintChanged(row, baselineFingerprint);
}

export function sheetRowQaFailureMessage(row: Record<string, string>) {
  const qa = String(row['QA Status'] || '').trim();
  const issues = String(row['QA Issues'] || '').trim();
  const score = String(row['AI Score'] || '').trim();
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

/** Match n8n batch “row done” logic — enough to show product in portal. */
export function isSheetRowComplete(row: Record<string, string>) {
  const shopifyUrl = normalizeSheetCellUrl(row['Shopify Product URL'] || '');
  if (shopifyUrl.startsWith('http')) return true;
  const batch = String(row['Batch run'] || '').trim().toUpperCase();
  if (batch === 'DONE') return true;
  const qa = String(row['QA Status'] || '').trim().toUpperCase();
  if (qa === 'PASS' && String(row['Title'] || '').trim()) return true;
  const status = String(row['Status'] || '').trim().toUpperCase();
  if (status === 'LIVE' || status === 'LIVE_DRAFT') {
    return Boolean(String(row['Title'] || '').trim() && String(row['Scrape Status'] || '').trim());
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
  return false;
}
