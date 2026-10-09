/** Frozen portal Option grid stored on Postgres run snapshots only. */
export type PortalVariantPresetSnapshot = {
  variantPresetId: string;
  variantProfile?: string;
  option1Name: string;
  option1Values: string;
  option2Name: string;
  option2Values: string;
  option3Name: string;
  option3Values: string;
  capturedAt: string;
};

/** Portal product row — aligned with Google Sheet / n8n pipeline columns. */
export type ProductRecord = {
  productUrl: string;
  forceBrowser: boolean;
  vendor: string;
  productCategory: string;
  variantProfile: string;
  variantPresetId: string;
  option1Name: string;
  option1Values: string;
  option2Name: string;
  option2Values: string;
  option3Name: string;
  option3Values: string;
  collection: string;
  title: string;
  description: string;
  productImageUrl: string;
  competitorPrice: string;
  competitorCurrency: string;
  sizes: string;
  colors: string;
  lengths: string;
  scrapedVariants: string;
  /** n8n Build Shopify product: scrape | portal_preset | none (sheet: Variant build source). */
  variantBuildSource: string;
  /** Shopify variant rows actually built (sheet: Variant build count). */
  variantBuildCount: number | null;
  /** Parsed scrape matrix row count (Scraped variants JSON). */
  scrapedVariantRowCount: number;
  /** Cartesian combo count from portal Option 1/2/3 columns. */
  portalPresetComboCount: number;
  /** Human-readable provenance line for history UI. */
  variantBuildSummary: string;
  /** Postgres snapshot only — portal Option grid at job save (not updated from live sheet). */
  portalVariantPresetSnapshot: PortalVariantPresetSnapshot | null;
  price: string;
  sku: string;
  inventoryQuantity: string;
  promptId: string;
  status: string;
  tags: string;
  seoTitle: string;
  seoDescription: string;
  imageAlt: string;
  shopifyCategory: string;
  disclosurePresetId: string;
  disclosures: string;
  scrapeStatus: string;
  scrapeMethod: string;
  sourceProductUrl: string;
  sourceTitle: string;
  sourceDescription: string;
  qaStatus: string;
  aiScore: number | null;
  overlapPercent: number | null;
  qaIssues: string;
  urlHandle: string;
  generatedFrontUrl: string;
  generatedBackUrl: string;
  generatedMaterialUrl: string;
  imageViewsStatus: string;
  modelFaceId: string;
  /** Legacy alias — same as front when Photoroom path runs (Track A). */
  generatedImageUrl: string;
  shopifyImageUrl: string;
  shopifyProductUrl: string;
  taxonomyCategoryGid: string;
  /** Resolved from GID via taxonomy-apparel-leaves.json (display only). */
  taxonomyCategoryName: string;
  taxonomyCategoryPath: string;
};

export type ScrapeLayer = {
  title?: string;
  description?: string;
  image_url?: string;
  competitor_price?: string;
  competitor_currency?: string;
  vendor?: string;
  product_category?: string;
  sku?: string;
  sizes?: string[];
  colors?: string[];
  /** Shopify `product.tags` (peek only — used for audience inference). */
  tags?: string[];
  /** JSON-LD BreadcrumbList names, e.g. ["Home", "Women", "Dresses"]. */
  breadcrumbs?: string[];
};

export const EMPTY_PRODUCT: ProductRecord = {
  productUrl: '',
  forceBrowser: false,
  vendor: '',
  productCategory: '',
  variantProfile: 'clothing_alpha',
  variantPresetId: 'uk-shirts',
  option1Name: 'Size',
  option1Values: '',
  option2Name: 'Color',
  option2Values: '',
  option3Name: '',
  option3Values: '',
  collection: '',
  title: '',
  description: '',
  productImageUrl: '',
  competitorPrice: '',
  competitorCurrency: 'USD',
  sizes: '',
  colors: '',
  lengths: '',
  scrapedVariants: '[]',
  variantBuildSource: '',
  variantBuildCount: null,
  scrapedVariantRowCount: 0,
  portalPresetComboCount: 0,
  variantBuildSummary: '',
  portalVariantPresetSnapshot: null,
  price: '',
  sku: '',
  inventoryQuantity: '1',
  promptId: 'mango-linen-qa90',
  status: 'LIVE_DRAFT',
  tags: '',
  seoTitle: '',
  seoDescription: '',
  imageAlt: '',
  shopifyCategory: 'Men > Shirts > Linen',
  disclosurePresetId: 'uk-shirts',
  disclosures: '',
  scrapeStatus: '',
  scrapeMethod: '',
  sourceProductUrl: '',
  sourceTitle: '',
  sourceDescription: '',
  qaStatus: '',
  aiScore: null,
  overlapPercent: null,
  qaIssues: '',
  urlHandle: '',
  generatedFrontUrl: '',
  generatedBackUrl: '',
  generatedMaterialUrl: '',
  imageViewsStatus: '',
  modelFaceId: '',
  generatedImageUrl: '',
  shopifyImageUrl: '',
  shopifyProductUrl: '',
  taxonomyCategoryGid: 'gid://shopify/TaxonomyCategory/aa-1-13-7',
  taxonomyCategoryName: 'Shirts',
  taxonomyCategoryPath: 'Apparel & Accessories > Clothing > Clothing Tops > Shirts',
};
