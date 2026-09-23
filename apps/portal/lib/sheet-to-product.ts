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

/** Match n8n batch “row done” logic — enough to show product in portal. */
export function isSheetRowComplete(row: Record<string, string>) {
  const shopifyUrl = String(row['Shopify Product URL'] || '').trim();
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
