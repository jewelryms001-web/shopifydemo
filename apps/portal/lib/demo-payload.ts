/** Pipeline step labels shown during Product tab runs. */
export const PIPELINE_STEPS = [
  { id: 'queue', label: 'Queue', icon: 'layers' },
  { id: 'scrape', label: 'Scrape', icon: 'globe' },
  { id: 'vision', label: 'Vision', icon: 'scan' },
  { id: 'copy', label: 'AI copy', icon: 'sparkles' },
  { id: 'qa', label: 'QA', icon: 'shield' },
  { id: 'shopify', label: 'Shopify', icon: 'bag' },
] as const;
