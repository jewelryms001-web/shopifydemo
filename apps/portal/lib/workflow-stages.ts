export type WorkflowStage = {
  id: string;
  title: string;
  summary: string;
  nodes: string[];
};

/** Simplified map of ShopifyProductAdd.V2 — matches CEO deck. */
export const WORKFLOW_VERSION = 'V2 · 64 nodes';

export const WORKFLOW_STAGES: WorkflowStage[] = [
  {
    id: 'trigger',
    title: 'Triggers & batch queue',
    summary: 'Sheet edit or Schedule batch (Batch run = GO). Full sheet read → one row per run.',
    nodes: [
      'Google Sheets Trigger',
      'Schedule batch',
      'Read Master sheet rows',
      'Batch route rows',
      'Validate sheet row',
    ],
  },
  {
    id: 'scrape',
    title: 'Scrape & enrich',
    summary: 'HTTP · Shopify .json · Browserless. Source Title/Description for copyright QA.',
    nodes: [
      'Route scrape method',
      'Fetch product page',
      'AI scrape product',
      'Apply scraped data',
      'Active product row',
    ],
  },
  {
    id: 'image',
    title: 'Image & vision',
    summary: 'Download for vision (Wix-safe) → Analyze → Photoroom → ImgBB → Resolve image.',
    nodes: [
      'Download image for vision',
      'Analyze image',
      'Reuse Photoroom output?',
      'Remove background Photoroom',
      'Resolve product image',
    ],
  },
  {
    id: 'qa',
    title: 'AI copy & QA',
    summary: 'Overlap vs competitor source · AI score ≥ 90 required before Shopify.',
    nodes: ['AI write listing', 'Check text overlap', 'AI QA score listing', 'QA score check 90'],
  },
  {
    id: 'shopify',
    title: 'Shopify publish',
    summary: 'Variants, GraphQL enrich, ImgBB binary upload with cache/retry, sheet write-back.',
    nodes: [
      'Build Shopify product',
      'Create a product',
      'Download ImgBB for Shopify',
      'Shopify GraphQL enrich',
      'Update sheet Shopify URLs',
    ],
  },
];

export const CREDENTIALS = [
  {
    id: 'google',
    name: 'Google Sheets',
    role: 'Product rows, batch GO, QA columns',
    pilot: 'Connected via n8n OAuth',
    future: 'App-owned OAuth per tenant',
  },
  {
    id: 'shopify',
    name: 'Shopify Admin',
    role: 'Draft products, images, collections',
    pilot: 'n8n Shopify credential',
    future: 'Encrypted store credential vault',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    role: 'Scrape gap-fill, vision, listing, QA',
    pilot: 'n8n / AI Gateway',
    future: 'Tenant keys + usage metering',
  },
  {
    id: 'photoroom',
    name: 'Photoroom',
    role: 'Background removal',
    pilot: 'HTTP header auth in n8n',
    future: 'Managed integration',
  },
  {
    id: 'imgbb',
    name: 'ImgBB',
    role: 'Staging image URL between Photoroom and Shopify',
    pilot: 'API key in n8n',
    future: 'Optional → own object storage',
  },
  {
    id: 'browserless',
    name: 'Browserless',
    role: 'Bot-protected fashion sites',
    pilot: 'Token in n8n query auth',
    future: 'Pooled browser workers',
  },
] as const;
