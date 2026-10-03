import type { ProductRecord } from './product-types';

export type ProductFieldDef = {
  key: keyof ProductRecord;
  label: string;
  multiline?: boolean;
  link?: boolean;
};

export type ProductFieldGroup = {
  title: string;
  fields: ProductFieldDef[];
};

/** All sheet-aligned ProductRecord fields for history / product UI. */
export const PRODUCT_FIELD_GROUPS: ProductFieldGroup[] = [
  {
    title: 'Source & scrape',
    fields: [
      { key: 'productUrl', label: 'Product URL', link: true },
      { key: 'sourceProductUrl', label: 'Source product URL', link: true },
      { key: 'forceBrowser', label: 'Force browser' },
      { key: 'vendor', label: 'Vendor' },
      { key: 'productCategory', label: 'Product category' },
      { key: 'sourceTitle', label: 'Source title' },
      { key: 'sourceDescription', label: 'Source description', multiline: true },
      { key: 'scrapeStatus', label: 'Scrape status' },
      { key: 'scrapeMethod', label: 'Scrape method' },
    ],
  },
  {
    title: 'Variant build (Shopify)',
    fields: [
      { key: 'variantBuildSource', label: 'Variant build source' },
      { key: 'variantBuildCount', label: 'Variant build count (Shopify)' },
      { key: 'variantBuildSummary', label: 'Variant build note', multiline: true },
      { key: 'scrapedVariantRowCount', label: 'Scrape matrix row count' },
      { key: 'portalPresetComboCount', label: 'Portal preset combo count' },
    ],
  },
  {
    title: 'Portal variant preset (lookup / sheet)',
    fields: [
      { key: 'variantProfile', label: 'Variant profile' },
      { key: 'variantPresetId', label: 'Variant preset ID' },
      { key: 'option1Name', label: 'Portal — Option 1 name' },
      { key: 'option1Values', label: 'Portal — Option 1 values' },
      { key: 'option2Name', label: 'Portal — Option 2 name' },
      { key: 'option2Values', label: 'Portal — Option 2 values' },
      { key: 'option3Name', label: 'Portal — Option 3 name' },
      { key: 'option3Values', label: 'Portal — Option 3 values' },
    ],
  },
  {
    title: 'Scrape variant extract',
    fields: [
      { key: 'sizes', label: 'Scrape — Sizes (legacy)' },
      { key: 'colors', label: 'Scrape — Colors (legacy)' },
      { key: 'lengths', label: 'Scrape — Lengths (legacy)' },
      { key: 'scrapedVariants', label: 'Scrape — variant matrix (JSON)', multiline: true },
    ],
  },
  {
    title: 'Pricing & SKU',
    fields: [
      { key: 'competitorPrice', label: 'Competitor price' },
      { key: 'competitorCurrency', label: 'Competitor currency' },
      { key: 'price', label: 'Price' },
      { key: 'sku', label: 'SKU' },
      { key: 'inventoryQuantity', label: 'Inventory qty' },
    ],
  },
  {
    title: 'Listing copy',
    fields: [
      { key: 'title', label: 'Title' },
      { key: 'description', label: 'Description (HTML)', multiline: true },
      { key: 'collection', label: 'Collection' },
      { key: 'tags', label: 'Tags' },
      { key: 'status', label: 'Status' },
      { key: 'promptId', label: 'Prompt ID' },
    ],
  },
  {
    title: 'SEO, taxonomy & media',
    fields: [
      { key: 'seoTitle', label: 'SEO title' },
      { key: 'seoDescription', label: 'SEO description', multiline: true },
      { key: 'imageAlt', label: 'Image alt text' },
      { key: 'productImageUrl', label: 'Scraped image URL', link: true },
      { key: 'imageViewsStatus', label: 'Image views status' },
      { key: 'modelFaceId', label: 'Model face ID' },
      { key: 'generatedFrontUrl', label: 'Generated front URL', link: true },
      { key: 'generatedBackUrl', label: 'Generated back URL', link: true },
      { key: 'generatedMaterialUrl', label: 'Generated material URL', link: true },
      { key: 'generatedImageUrl', label: 'Generated image URL (legacy)', link: true },
      { key: 'shopifyImageUrl', label: 'Shopify CDN image', link: true },
      { key: 'urlHandle', label: 'URL handle' },
      { key: 'shopifyCategory', label: 'Shopify category (sheet / Type hint)' },
      { key: 'taxonomyCategoryName', label: 'Shopify taxonomy name' },
      { key: 'taxonomyCategoryPath', label: 'Shopify taxonomy path' },
      { key: 'taxonomyCategoryGid', label: 'Shopify taxonomy GID' },
      { key: 'disclosurePresetId', label: 'Disclosure preset ID' },
      { key: 'disclosures', label: 'Disclosures', multiline: true },
    ],
  },
  {
    title: 'QA & Shopify',
    fields: [
      { key: 'qaStatus', label: 'QA status' },
      { key: 'aiScore', label: 'AI score' },
      { key: 'overlapPercent', label: 'Overlap %' },
      { key: 'qaIssues', label: 'QA notes', multiline: true },
      { key: 'shopifyProductUrl', label: 'Shopify product URL', link: true },
    ],
  },
];

export function formatProductFieldValue(product: ProductRecord, key: keyof ProductRecord) {
  const v = product[key];
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  if (key === 'variantBuildSource') {
    const s = String(v).toLowerCase();
    if (s === 'scrape') return 'scrape (matrix wins)';
    if (s === 'portal_preset') return 'portal_preset (Option 1/2/3)';
    if (s === 'none') return 'none (single variant)';
  }
  return String(v);
}

export function isHttpFieldValue(value: string) {
  return value.startsWith('http://') || value.startsWith('https://');
}
