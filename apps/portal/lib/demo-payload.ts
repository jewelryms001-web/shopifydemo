/** Fake output for live demo run (mirrors real pipeline fields). */
export const DEMO_SOURCE_URL =
  'https://shop.mango.com/gb/en/p/men/shirts/linen/regular-fit-linen-shirt';

export function buildDemoResult() {
  return {
    source_url: DEMO_SOURCE_URL,
    status: 'complete',
    shopify_title: 'Regular Fit Linen Shirt — Light Beige',
    shopify_handle: 'regular-fit-linen-shirt-beige',
    shopify_price: '49.99',
    shopify_vendor: 'Mango',
    shopify_image:
      'https://images.unsplash.com/photo-1596755094514-f87e34085b56?w=480&h=600&fit=crop',
    qa_score: 92,
    variant_count: 5,
    draft_url: 'https://admin.shopify.com/store/8kqexi-2j/products/regular-fit-linen-shirt-beige',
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
