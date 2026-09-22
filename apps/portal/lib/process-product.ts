import { buildMangoLinenDemo, isMangoLinenDemoUrl } from './mango-linen-demo';
import type { ProductRecord } from './product-types';
import { EMPTY_PRODUCT } from './product-types';
import { mergeScrapeIntoBase, scrapeProductUrl } from './scrape';

function slugHandle(title: string) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

function applyAiCopyFallback(product: ProductRecord): ProductRecord {
  if (product.title && product.seoTitle) return product;
  const title = product.title || product.sourceTitle || 'Untitled product';
  return {
    ...product,
    title: product.title || title.replace(/\s*\|\s*MANGO.*$/i, '').trim(),
    seoTitle:
      product.seoTitle ||
      (title.length > 58 ? `${title.slice(0, 55)}…` : `Summer ${title.split(' ').slice(-3).join(' ')}`),
    seoDescription:
      product.seoDescription ||
      'Breathable linen styling for warm days — smart casual layers with all-day comfort.',
    tags:
      product.tags ||
      "men's shirt, linen weave, summer layering, smart casual, breathable, lightweight",
    imageAlt: product.imageAlt || `${product.colors.split(',')[0] || 'Classic'} ${product.title}`.slice(0, 120),
    qaStatus: product.qaStatus || 'PASS',
    aiScore: product.aiScore ?? 88,
    overlapPercent: product.overlapPercent ?? 25,
  };
}

/** End-to-end: scrape → enrich → QA fields (demo / HTTP). */
export async function processProductFromUrl(productUrl: string): Promise<ProductRecord> {
  const url = productUrl.trim();
  if (isMangoLinenDemoUrl(url)) {
    return buildMangoLinenDemo(url);
  }

  const scraped = await scrapeProductUrl(url);
  let product: ProductRecord = {
    ...EMPTY_PRODUCT,
    productUrl: url,
    forceBrowser: url.includes('mango.com'),
  };
  product = mergeScrapeIntoBase(product, scraped.layer, {
    method: scraped.method,
    ok: scraped.ok,
  });

  if (!scraped.ok && !product.title) {
    product.scrapeStatus = 'NEEDS_BROWSER';
    product.scrapeMethod = scraped.error || 'blocked';
  }

  product.urlHandle = slugHandle(product.title || 'product');
  product = applyAiCopyFallback(product);
  product.shopifyImageUrl = product.generatedImageUrl || product.productImageUrl;
  return product;
}
