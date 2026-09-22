import { buildMangoLinenDemo } from './mango-linen-demo';

/** Fake output for live demo run (mirrors real pipeline fields). */
export const DEMO_SOURCE_URL =
  'https://shop.mango.com/us/en/p/men/shirts/linen/regular-fit-100-linen-shirt/37031400/51/00';

export function buildDemoResult() {
  const p = buildMangoLinenDemo(DEMO_SOURCE_URL);
  const sizeCount = p.option1Values.split(',').filter(Boolean).length;
  const colorCount = p.option2Values.split(',').filter(Boolean).length;
  return {
    source_url: p.productUrl,
    status: 'complete',
    shopify_title: p.title,
    shopify_handle: p.urlHandle,
    shopify_price: p.price,
    shopify_vendor: p.vendor,
    shopify_image: p.shopifyImageUrl || p.generatedImageUrl || p.productImageUrl,
    qa_score: p.aiScore,
    variant_count: sizeCount * colorCount,
    draft_url: p.shopifyProductUrl,
  };
}

export const PIPELINE_STEPS = [
  { id: 'queue', label: 'Queue', icon: 'layers' },
  { id: 'scrape', label: 'Scrape', icon: 'globe' },
  { id: 'vision', label: 'Vision', icon: 'scan' },
  { id: 'copy', label: 'AI copy', icon: 'sparkles' },
  { id: 'qa', label: 'QA', icon: 'shield' },
  { id: 'shopify', label: 'Shopify', icon: 'bag' },
] as const;
