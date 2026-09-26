/**
 * Phase 3: Shopify product organization — taxonomy category, collections, metafields.
 */

const ORG = {};

// Override via sheet column "Shopify Category" (full TaxonomyCategory GID).
ORG.TAXONOMY_GIDS = {
  "accessory": 'gid://shopify/TaxonomyCategory/aa-5-4',
  "bag": 'gid://shopify/TaxonomyCategory/aa-5-4',
  "bags": 'gid://shopify/TaxonomyCategory/aa-5-4',
  "blazer": 'gid://shopify/TaxonomyCategory/aa-1-10-2-18',
  "blouse": 'gid://shopify/TaxonomyCategory/aa-1-13-1',
  "bomber": 'gid://shopify/TaxonomyCategory/aa-1-10-2-2',
  "boot": 'gid://shopify/TaxonomyCategory/aa-8-3',
  "coat": 'gid://shopify/TaxonomyCategory/aa-1-10-2-5',
  "coats": 'gid://shopify/TaxonomyCategory/aa-1-10-2-5',
  "dress": 'gid://shopify/TaxonomyCategory/aa-1-4',
  "dresses": 'gid://shopify/TaxonomyCategory/aa-1-4',
  "hoodie": 'gid://shopify/TaxonomyCategory/aa-1-13-13',
  "hoodies": 'gid://shopify/TaxonomyCategory/aa-1-13-13',
  "jacket": 'gid://shopify/TaxonomyCategory/aa-1-10-2-11',
  "jackets": 'gid://shopify/TaxonomyCategory/aa-1-10-2-11',
  "jean": 'gid://shopify/TaxonomyCategory/aa-1-12-4',
  "jeans": 'gid://shopify/TaxonomyCategory/aa-1-12-4',
  "legging": 'gid://shopify/TaxonomyCategory/aa-1-12-8',
  "linen": 'gid://shopify/TaxonomyCategory/aa-1-13-7',
  "outerwear": 'gid://shopify/TaxonomyCategory/aa-1-10-2-11',
  "pant": 'gid://shopify/TaxonomyCategory/aa-1-12',
  "pants": 'gid://shopify/TaxonomyCategory/aa-1-12',
  "polo": 'gid://shopify/TaxonomyCategory/aa-1-13-6',
  "puff": 'gid://shopify/TaxonomyCategory/aa-1-10-2-9',
  "puffer": 'gid://shopify/TaxonomyCategory/aa-1-10-2-9',
  "shirt": 'gid://shopify/TaxonomyCategory/aa-1-13-7',
  "shirts": 'gid://shopify/TaxonomyCategory/aa-1-13-7',
  "shoe": 'gid://shopify/TaxonomyCategory/aa-8-8',
  "shoes": 'gid://shopify/TaxonomyCategory/aa-8-8',
  "short": 'gid://shopify/TaxonomyCategory/aa-1-1-1-3',
  "shorts": 'gid://shopify/TaxonomyCategory/aa-1-1-1-3',
  "skirt": 'gid://shopify/TaxonomyCategory/aa-1-15',
  "sneaker": 'gid://shopify/TaxonomyCategory/aa-8-8',
  "sneakers": 'gid://shopify/TaxonomyCategory/aa-8-8',
  "sweatshirt": 'gid://shopify/TaxonomyCategory/aa-1-13-14',
  "sweatshirts": 'gid://shopify/TaxonomyCategory/aa-1-13-14',
  "t-shirt": 'gid://shopify/TaxonomyCategory/aa-1-13-8',
  "trouser": 'gid://shopify/TaxonomyCategory/aa-1-12-11',
  "trucker": 'gid://shopify/TaxonomyCategory/aa-1-10-2-14',
  "tshirt": 'gid://shopify/TaxonomyCategory/aa-1-13-8',
};

// Leaf categories from lookup/shopify-taxonomy-gids.json (run sync-taxonomy-gids-to-org.py after edits).
const SHIRTS = 'gid://shopify/TaxonomyCategory/aa-1-13-7';
const TSHIRTS = 'gid://shopify/TaxonomyCategory/aa-1-13-8';
const DRESSES = 'gid://shopify/TaxonomyCategory/aa-1-4';
const OUTERWEAR = 'gid://shopify/TaxonomyCategory/aa-1-10-2-11';
const TRUCKER = 'gid://shopify/TaxonomyCategory/aa-1-10-2-14';

// First match wins — most specific rules at top. Sheet column "Shopify Category" overrides all of this.
ORG.TAXONOMY_RULES = [
  { test: (h) => /\b(t-?shirts?|tshirts?)\b/.test(h), gid: TSHIRTS, label: 'T-Shirts' },
  { test: (h) => /\b(tee|tees)\b/.test(h) && !/\bshirt\b/.test(h), gid: TSHIRTS, label: 'T-Shirts' },
  { test: (h) => /\btrucker\b/.test(h), gid: ORG.TAXONOMY_GIDS.trucker || TRUCKER, label: 'Trucker Jackets' },
  { test: (h) => /\bbombers?\b/.test(h), gid: ORG.TAXONOMY_GIDS.bomber, label: 'Bomber Jackets' },
  { test: (h) => /\bpuffers?\b/.test(h), gid: ORG.TAXONOMY_GIDS.puff, label: 'Puffer Jackets' },
  { test: (h) => /\b(hoodies?)\b/.test(h), gid: ORG.TAXONOMY_GIDS.hoodie, label: 'Hoodies' },
  { test: (h) => /\bsweatshirts?\b/.test(h), gid: ORG.TAXONOMY_GIDS.sweatshirt, label: 'Sweatshirts' },
  { test: (h) => /\b(coats?|overcoats?|parkas?|trench)\b/.test(h), gid: ORG.TAXONOMY_GIDS.coat, label: 'Coats' },
  { test: (h) => /\b(jackets?|blazers?|outerwear)\b/.test(h), gid: ORG.TAXONOMY_GIDS.jacket || OUTERWEAR, label: 'Jackets' },
  { test: (h) => /\b(maxi\s+dresses?|midi\s+dress(?:es)?|dresses?|gowns?)\b/.test(h), gid: DRESSES, label: 'Dresses' },
  { test: (h) => /-dress(?:-|\?|$)/.test(h), gid: DRESSES, label: 'Dresses (URL slug)' },
  { test: (h) => /\blinen\b/.test(h) && /\bshirts?\b/.test(h) && !/\b(dresses?|gowns?|maxi)\b/.test(h), gid: SHIRTS, label: 'Shirts (linen)' },
  {
    test: (h) => /\bshirts?\b/.test(h) && !/\bt-/.test(h) && !/\b(dresses?|gowns?|maxi)\b/.test(h),
    gid: SHIRTS,
    label: 'Shirts',
  },
  {
    test: (h) =>
      /\b(jeans?|denim)\b/.test(h) && !/\b(trucker|jacket|coat|blazer|outerwear)\b/.test(h),
    gid: ORG.TAXONOMY_GIDS.jeans,
    label: 'Jeans',
  },
  { test: (h) => /\b(trousers?|pants?|chinos?)\b/.test(h), gid: ORG.TAXONOMY_GIDS.trouser, label: 'Trousers' },
  { test: (h) => /\b(shoes?|sneakers?|boots?|trainers?|footwear)\b/.test(h), gid: ORG.TAXONOMY_GIDS.shoes, label: 'Shoes' },
  { test: (h) => /\b(bags?|handbags?|totes?)\b/.test(h), gid: ORG.TAXONOMY_GIDS.bags, label: 'Bags' },
];

// Match your Shopify admin metafield definition (Settings → Metafields and metaobjects → Products).
ORG.METAFIELD_DEFS = {
  disclosures: {
    namespace: 'custom',
    key: 'disclosures',
    type: 'multi_line_text_field',
  },
};

ORG.slugify = function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
};

ORG.productGid = function productGid(restId) {
  const id = String(restId || '').trim();
  if (!id) return '';
  if (id.startsWith('gid://')) return id;
  return `gid://shopify/Product/${id}`;
};

ORG.buildTaxonomyHaystack = function buildTaxonomyHaystack(row, listing) {
  return [
    row['Product URL'],
    row.source_product_url,
    row['Product category'],
    row.validated_category,
    row['Prompt Category'],
    row.Title,
    row['Product title'],
    row.tags,
    row.Tags,
    listing?.title,
    listing?.collection,
    listing?.tags,
  ].join(' ').toLowerCase();
};

ORG.resolveTaxonomyGid = function resolveTaxonomyGid(row, listing) {
  const explicit = String(row['Shopify Category'] || row.shopify_category_gid || '').trim();
  if (explicit.startsWith('gid://shopify/TaxonomyCategory/')) return explicit;

  const hay = ORG.buildTaxonomyHaystack(row, listing);
  for (const rule of ORG.TAXONOMY_RULES) {
    if (rule.test(hay)) return rule.gid;
  }

  // Legacy substring fallback for uncommon keywords in TAXONOMY_GIDS
  const ordered = Object.entries(ORG.TAXONOMY_GIDS).sort((a, b) => b[0].length - a[0].length);
  for (const [key, gid] of ordered) {
    if (key.includes('-')) {
      if (hay.includes(key)) return gid;
    } else if (new RegExp(`\\b${key}s?\\b`).test(hay)) {
      return gid;
    }
  }
  return '';
};

ORG.resolveTaxonomyLabel = function resolveTaxonomyLabel(row, listing) {
  const explicit = String(row['Shopify Category'] || row.shopify_category_gid || '').trim();
  if (explicit) return explicit;
  const hay = ORG.buildTaxonomyHaystack(row, listing);
  for (const rule of ORG.TAXONOMY_RULES) {
    if (rule.test(hay)) return rule.label;
  }
  return '';
};

ORG.resolveDisclosures = function resolveDisclosures(row) {
  return String(row.Disclosures || row.disclosures || '').trim();
};

/** Shopify admin “Type” field (product_type on REST). */
ORG.resolveShopifyProductType = function resolveShopifyProductType(row, listing) {
  const lookup = String(
    row.Type || row['Product category'] || row.validated_category || '',
  ).trim();
  if (lookup.includes('>')) return lookup;
  return String(listing?.product_type || lookup || '').trim();
};

ORG.resolveCollectionHandle = function resolveCollectionHandle(row, listing) {
  const explicit = String(row.Collection || row.collection_handle || '').trim();
  if (explicit) return ORG.slugify(explicit);

  const path = String(listing?.collection || row['Product category'] || '').trim();
  if (!path) return '';

  const parts = path.split(/>|\/|,/).map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    return ORG.slugify(`${parts[0]}-${parts[parts.length - 1]}`);
  }
  return ORG.slugify(parts[0] || path);
};

/** REST create ignores category — use GraphQL after create instead. */
ORG.enrichProduct = function enrichProduct(product, row, listing) {
  const collectionHandle = ORG.resolveCollectionHandle(row, listing);
  if (collectionHandle) {
    const tag = `collection:${collectionHandle}`;
    const existing = String(product.tags || '');
    product.tags = existing ? `${existing}, ${tag}` : tag;
  }

  return {
    category_gid: ORG.resolveTaxonomyGid(row, listing),
    collection_handle: collectionHandle,
    disclosures: ORG.resolveDisclosures(row),
  };
};

/**
 * Build GraphQL request for taxonomy category + Disclosures metafield (post REST create).
 */
ORG.buildGraphqlEnrichment = function buildGraphqlEnrichment(row, productRestId, listing) {
  const productGid = ORG.productGid(productRestId);
  const categoryGid = ORG.resolveTaxonomyGid(row, listing);
  const disclosures = ORG.resolveDisclosures(row);

  const parts = [];
  const variables = {};

  if (categoryGid) {
    parts.push(`
      setCategory: productSet(input: $categoryInput) {
        product { id category { id fullName } }
        userErrors { field message }
      }
    `);
    variables.categoryInput = { id: productGid, category: categoryGid };
  }

  if (disclosures) {
    const def = ORG.METAFIELD_DEFS.disclosures;
    parts.push(`
      setDisclosures: metafieldsSet(metafields: $metafields) {
        metafields { id namespace key }
        userErrors { field message }
      }
    `);
    variables.metafields = [{
      ownerId: productGid,
      namespace: def.namespace,
      key: def.key,
      type: def.type,
      value: disclosures,
    }];
  }

  if (parts.length === 0) {
    return { skip: true, category_gid: '', disclosures: '' };
  }

  const varDecl = [];
  if (categoryGid) varDecl.push('$categoryInput: ProductSetInput!');
  if (disclosures) varDecl.push('$metafields: [MetafieldsSetInput!]!');

  const query = `mutation enrichProduct(${varDecl.join(', ')}) { ${parts.join('\n')} }`;

  return {
    skip: false,
    category_gid: categoryGid,
    category_label: ORG.resolveTaxonomyLabel(row, listing),
    shopify_type: ORG.resolveShopifyProductType(row, listing),
    disclosures,
    product_gid: productGid,
    body: { query, variables },
  };
};

if (typeof module !== 'undefined') module.exports = ORG;
