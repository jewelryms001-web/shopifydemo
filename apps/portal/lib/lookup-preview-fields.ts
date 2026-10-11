/** Sheet columns the portal writes on Run — safe to import from client components. */

export const PORTAL_LOOKUP_WRITE_KEYS = [
  'Vendor',
  'Product category',
  'Type',
  'Variant profile',
  'Variant preset ID',
  'Option 1 name',
  'Option 1 values',
  'Option 2 name',
  'Option 2 values',
  'Option 3 name',
  'Option 3 values',
  'Collection',
  'Target audience',
  'Shopify Category',
  'Disclosure preset ID',
  'Disclosures',
  'Prompt ID',
  'Prompt Title',
  'Prompt Description',
  'Prompt Tags',
  'Prompt SEO title',
  'Prompt SEO description',
  'Prompt Image alt',
  'Prompt Category',
] as const;

export const PORTAL_LOOKUP_CRITICAL_KEYS = [
  'Vendor',
  'Product category',
  'Prompt ID',
  'Prompt Title',
  'Shopify Category',
] as const;

const PROMPT_PREVIEW_KEYS = [
  'Prompt ID',
  'Prompt Title',
  'Prompt Description',
  'Prompt Tags',
  'Prompt SEO title',
  'Prompt SEO description',
  'Prompt Image alt',
  'Prompt Category',
] as const;

export const LOOKUP_PREVIEW_SECTIONS: {
  id: string;
  label: string;
  keys: readonly string[];
}[] = [
  {
    id: 'core',
    label: 'Vendor, category, collection',
    keys: [
      'Vendor',
      'Product category',
      'Type',
      'Collection',
      'Target audience',
      'Variant profile',
      'Variant preset ID',
    ],
  },
  {
    id: 'variants',
    label: 'Variant options (from preset)',
    keys: [
      'Option 1 name',
      'Option 1 values',
      'Option 2 name',
      'Option 2 values',
      'Option 3 name',
      'Option 3 values',
    ],
  },
  {
    id: 'prompts',
    label: 'AI prompts (Prompt library)',
    keys: PROMPT_PREVIEW_KEYS,
  },
  {
    id: 'taxonomy',
    label: 'Shopify taxonomy & disclosures',
    keys: ['Shopify Category', 'Disclosure preset ID', 'Disclosures'],
  },
];
