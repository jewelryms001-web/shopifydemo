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
    title: 'Variants & pricing',
    fields: [
      { key: 'variantProfile', label: 'Variant profile' },
      { key: 'variantPresetId', label: 'Variant preset ID' },
      { key: 'option1Name', label: 'Option 1 name' },
      { key: 'option1Values', label: 'Option 1 values' },
      { key: 'option2Name', label: 'Option 2 name' },
      { key: 'option2Values', label: 'Option 2 values' },
      { key: 'option3Name', label: 'Option 3 name' },
      { key: 'option3Values', label: 'Option 3 values' },
      { key: 'sizes', label: 'Sizes' },
      { key: 'colors', label: 'Colors' },
      { key: 'lengths', label: 'Lengths' },
      { key: 'scrapedVariants', label: 'Scraped variants (JSON)', multiline: true },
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
      { key: 'generatedImageUrl', label: 'Generated image URL', link: true },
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
  return String(v);
}

export function isHttpFieldValue(value: string) {
  return value.startsWith('http://') || value.startsWith('https://');
}
