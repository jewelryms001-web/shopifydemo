/**
 * Phase 3: Shopify product organization — taxonomy category, collections, metafields.
 */

const ORG = {};

ORG.DISCLOSURE_LIBRARY = [
  {"preset_id": "uk-shirts", "match_profile": "clothing_alpha", "keyword": "shirt", "priority": "10", "disclosure_text": "Care: Machine wash at 30°C with similar colours. Do not bleach. Iron on low heat. Fit notes: Refer to size guide for chest and length. Colour may vary slightly between batches."},
  {"preset_id": "uk-shirts", "match_profile": "clothing_alpha", "keyword": "blouse", "priority": "10", "disclosure_text": "Care: Machine wash at 30°C on gentle cycle. Cool iron if needed. Fabric content shown on garment label. Sizing follows UK alpha (XS–XXL)."},
  {"preset_id": "uk-shirts", "match_profile": "clothing_alpha", "keyword": "tee", "priority": "10", "disclosure_text": "Care: Machine wash at 30°C inside out. Do not tumble dry on high heat. True-to-size UK fit; size up for relaxed fit."},
  {"preset_id": "uk-outerwear", "match_profile": "clothing_alpha", "keyword": "sweater", "priority": "9", "disclosure_text": "Care: Hand wash or dry clean wool/cashmere per label. Lay flat to dry. UK sizing; knit may relax slightly after wear."},
  {"preset_id": "uk-outerwear", "match_profile": "clothing_alpha", "keyword": "blazer", "priority": "9", "disclosure_text": "Care: Follow garment care label. Dry clean or gentle hand wash when stated for linen/wool. Press or steam structured pieces from reverse. UK sizing; size for layering."},
  {"preset_id": "uk-outerwear", "match_profile": "clothing_alpha", "keyword": "outerwear", "priority": "7", "disclosure_text": "Care: Follow garment care label. Professional clean for structured outerwear when stated. Designed for UK weather layering. Zip and pocket layout may vary by style."},
  {"preset_id": "uk-outerwear", "match_profile": "clothing_alpha", "keyword": "hoodie", "priority": "8", "disclosure_text": "Care: Machine wash cold, gentle cycle. Do not iron decoration. Warm layer — check lining and fill on garment label. UK sizing; consider layering when choosing size."},
  {"preset_id": "uk-outerwear", "match_profile": "clothing_alpha", "keyword": "trucker", "priority": "9", "disclosure_text": "Care: Machine wash cold inside out to preserve denim colour. Do not bleach. Line dry or tumble low. Classic trucker fit — size up for heavy layering. Hardware and wash may vary from photos."},
  {"preset_id": "uk-outerwear", "match_profile": "clothing_alpha", "keyword": "jacket", "priority": "8", "disclosure_text": "Care: Follow garment care label. Professional clean for structured outerwear when stated. Designed for UK weather layering. Zip and pocket layout may vary by style."},
  {"preset_id": "uk-outerwear", "match_profile": "clothing_alpha", "keyword": "coat", "priority": "8", "disclosure_text": "Care: Follow care label. Dry clean or specialist clean for wool coats when stated. UK sizing with room for knitwear underneath."},
  {"preset_id": "uk-outerwear", "match_profile": "clothing_alpha", "keyword": "bomber", "priority": "8", "disclosure_text": "Care: Machine wash cold or dry clean per label. Lightweight insulated layer. UK alpha sizing. Rib trims and hardware may differ from reference images."},
  {"preset_id": "uk-outerwear", "match_profile": "clothing_alpha", "keyword": "puffer", "priority": "8", "disclosure_text": "Care: Machine wash gentle or specialist clean per fill type on label. Packable insulation — allow garment to loft after wash. True UK fit."},
  {"preset_id": "uk-pants", "match_profile": "clothing_alpha", "keyword": "pant", "priority": "10", "disclosure_text": "Care: Machine wash at 30°C. Tumble dry low if label allows. UK alpha sizing — see size guide for rise and leg shape."},
  {"preset_id": "uk-pants", "match_profile": "clothing_alpha", "keyword": "pants", "priority": "10", "disclosure_text": "Care: Machine wash at 30°C. Tumble dry low if label allows. UK alpha sizing — see size guide for rise and leg shape."},
  {"preset_id": "uk-pants", "match_profile": "clothing_alpha", "keyword": "trouser", "priority": "10", "disclosure_text": "Care: Machine wash at 30°C. Iron medium heat. UK alpha sizing (XS–XXL). Inseam/length on size chart where listed."},
  {"preset_id": "uk-pants", "match_profile": "clothing_alpha", "keyword": "chino", "priority": "10", "disclosure_text": "Care: Wash at 30°C. Cool iron. Classic UK alpha sizing. Colour may transfer when new — wash with similar tones first."},
  {"preset_id": "uk-trousers", "match_profile": "clothing_numeric", "keyword": "trouser", "priority": "10", "disclosure_text": "Care: Machine wash at 30°C. Iron medium heat. Numeric waist sizing (inches). Inseam/length on label where applicable."},
  {"preset_id": "uk-trousers", "match_profile": "clothing_numeric", "keyword": "pant", "priority": "10", "disclosure_text": "Care: Machine wash at 30°C. Tumble dry low if label allows. Waist sizing in inches. Check rise and leg shape on size chart."},
  {"preset_id": "uk-trousers", "match_profile": "clothing_numeric", "keyword": "chino", "priority": "10", "disclosure_text": "Care: Wash at 30°C. Cool iron. Classic UK waist sizing. Colour may transfer when new — wash with similar tones first."},
  {"preset_id": "uk-jeans", "match_profile": "clothing_numeric", "keyword": "jean", "priority": "5", "disclosure_text": "Care: Wash inside out at 30°C. Do not bleach. Denim may soften with wear. Waist × length sizing — see size guide."},
  {"preset_id": "uk-jeans", "match_profile": "clothing_numeric", "keyword": "denim", "priority": "5", "disclosure_text": "Care: Cold wash to preserve colour. Stretch denim: follow label for tumble dry. UK waist and leg length combinations."},
  {"preset_id": "uk-shoes", "match_profile": "footwear_uk", "keyword": "shoe", "priority": "10", "disclosure_text": "Fit: UK whole sizes. Try with intended socks. Materials and sole type on box/label. Allow breaking-in period for leather."},
  {"preset_id": "uk-shoes", "match_profile": "footwear_uk", "keyword": "sneaker", "priority": "10", "disclosure_text": "Fit: UK sizing. True to size for most styles. Wipe clean; avoid machine wash unless label states trainer-safe."},
  {"preset_id": "uk-shoes", "match_profile": "footwear_uk", "keyword": "boot", "priority": "10", "disclosure_text": "Fit: UK sizes. Waterproofing varies by style — check product details. Use shoe trees for leather care."},
  {"preset_id": "uk-shoes", "match_profile": "footwear_uk", "keyword": "trainer", "priority": "10", "disclosure_text": "Fit: UK sizing. Suitable for everyday wear. Clean with damp cloth; air dry away from direct heat."},
  {"preset_id": "uk-dresses", "match_profile": "clothing_alpha", "keyword": "dress", "priority": "10", "disclosure_text": "Care: Machine wash gentle or hand wash per label. UK alpha sizing. Length noted on size chart (mini/midi/maxi)."},
  {"preset_id": "uk-bags", "match_profile": "one_size", "keyword": "bag", "priority": "10", "disclosure_text": "Care: Wipe with damp cloth. Avoid prolonged rain unless stated water-resistant. One size — check strap drop on listing."},
  {"preset_id": "uk-bags", "match_profile": "one_size", "keyword": "belt", "priority": "10", "disclosure_text": "Sizing: belt length/width on label. Leather may require conditioning. Buckle finish may vary slightly."},
  {"preset_id": "uk-general", "match_profile": "generic", "keyword": "", "priority": "99", "disclosure_text": "Care: Always follow the garment label. UK sizing standards apply. Colours and details may vary slightly from photography. Contact us before purchase if you need exact measurements."},
];

// Override via sheet column "Shopify Category" (full TaxonomyCategory GID).
ORG.TAXONOMY_GIDS = {
  "accessory": 'gid://shopify/TaxonomyCategory/aa-5-4',
  "bag": 'gid://shopify/TaxonomyCategory/aa-5-4',
  "bags": 'gid://shopify/TaxonomyCategory/aa-5-4',
  "blazer": 'gid://shopify/TaxonomyCategory/aa-1-10-2-18',
  "blouse": 'gid://shopify/TaxonomyCategory/aa-1-13-1',
  "bomber": 'gid://shopify/TaxonomyCategory/aa-1-10-2-2',
  "boot": 'gid://shopify/TaxonomyCategory/aa-8-3',
  "cardigan": 'gid://shopify/TaxonomyCategory/aa-1-13-12',
  "coat": 'gid://shopify/TaxonomyCategory/aa-1-10-2-5',
  "coats": 'gid://shopify/TaxonomyCategory/aa-1-10-2-5',
  "dress": 'gid://shopify/TaxonomyCategory/aa-1-4',
  "dresses": 'gid://shopify/TaxonomyCategory/aa-1-4',
  "field jacket": 'gid://shopify/TaxonomyCategory/aa-1-10-2-13',
  "field-jacket": 'gid://shopify/TaxonomyCategory/aa-1-10-2-13',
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
  "sweater": 'gid://shopify/TaxonomyCategory/aa-1-13-12',
  "sweaters": 'gid://shopify/TaxonomyCategory/aa-1-13-12',
  "sweatshirt": 'gid://shopify/TaxonomyCategory/aa-1-13-14',
  "sweatshirts": 'gid://shopify/TaxonomyCategory/aa-1-13-14',
  "t-shirt": 'gid://shopify/TaxonomyCategory/aa-1-13-8',
  "trench": 'gid://shopify/TaxonomyCategory/aa-1-10-2-13',
  "trouser": 'gid://shopify/TaxonomyCategory/aa-1-12-11',
  "trucker": 'gid://shopify/TaxonomyCategory/aa-1-10-2-14',
  "tshirt": 'gid://shopify/TaxonomyCategory/aa-1-13-8',
  "windbreaker": 'gid://shopify/TaxonomyCategory/aa-1-10-2-16',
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
  {
    test: (h) => /\bfield[- ]?jackets?\b/.test(h),
    gid: ORG.TAXONOMY_GIDS['field-jacket'] || 'gid://shopify/TaxonomyCategory/aa-1-10-2-13',
    label: 'Field jacket → Trench Coats',
  },
  {
    test: (h) => /\btrench\b/.test(h),
    gid: ORG.TAXONOMY_GIDS.trench || 'gid://shopify/TaxonomyCategory/aa-1-10-2-13',
    label: 'Trench Coats',
  },
  {
    test: (h) => /\bwindbreakers?\b/.test(h),
    gid: ORG.TAXONOMY_GIDS.windbreaker || 'gid://shopify/TaxonomyCategory/aa-1-10-2-16',
    label: 'Windbreakers',
  },
  { test: (h) => /\b(coats?|overcoats?|parkas?)\b/.test(h), gid: ORG.TAXONOMY_GIDS.coat, label: 'Coats' },
  {
    test: (h) => /\bblazers?\b/.test(h),
    gid: ORG.TAXONOMY_GIDS.blazer || 'gid://shopify/TaxonomyCategory/aa-1-10-2-18',
    label: 'Blazers',
  },
  {
    test: (h) => /\b(jackets?|outerwear)\b/.test(h) && !/\bblazers?\b/.test(h),
    gid: ORG.TAXONOMY_GIDS.jacket || OUTERWEAR,
    label: 'Jackets',
  },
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

/** Men/Women from sheet + URL — ignore stale wrong taxonomy GIDs on the row. */
ORG.inferAudienceFromRow = function inferAudienceFromRow(row) {
  const t = String(row['Target audience'] || row.target_audience || '').trim().toLowerCase();
  if (t.startsWith('men')) return 'men';
  if (t.startsWith('women')) return 'women';
  if (t.startsWith('kid')) return 'kids';
  const cat = String(row['Product category'] || row.Type || '').trim().toLowerCase();
  if (cat.startsWith('men >') || cat.startsWith('men>')) return 'men';
  if (cat.startsWith('women >') || cat.startsWith('women>')) return 'women';
  const u = String(row['Product URL'] || row.source_product_url || '').toLowerCase();
  if (/\/mens?\//.test(u) || u.includes('/men-') || u.includes('mens-')) return 'men';
  if (/\/womens?\//.test(u) || u.includes('/women-') || u.includes('womens-')) return 'women';
  return '';
};

ORG.taxonomyPathForGid = function taxonomyPathForGid(gid) {
  const id = String(gid || '').split('/').pop() || '';
  const paths = {
    'aa-1-13-7': 'apparel & accessories > clothing > clothing tops > shirts',
    'aa-1-6-12':
      "apparel & accessories > clothing > lingerie > women's undershirts",
  };
  return paths[id] || '';
};

ORG.taxonomyGidAllowedForAudience = function taxonomyGidAllowedForAudience(gid, audience) {
  if (!gid || !audience) return true;
  const fromMap = ORG.taxonomyPathForGid(gid);
  const full = fromMap || String(gid).toLowerCase();
  if (audience === 'men') {
    if (full.includes('lingerie') || full.includes("women's") || full.includes('maternity')) {
      return false;
    }
  }
  if (audience === 'women') {
    if (full.includes("men's") && !full.includes("women's")) return false;
  }
  return true;
};

ORG.resolveTaxonomyGid = function resolveTaxonomyGid(row, listing) {
  const explicit = String(row['Shopify Category'] || row.shopify_category_gid || '').trim();
  const audience = ORG.inferAudienceFromRow(row);
  if (
    explicit.startsWith('gid://shopify/TaxonomyCategory/') &&
    ORG.taxonomyGidAllowedForAudience(explicit, audience)
  ) {
    return explicit;
  }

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


/** Avoid baggy→bag, chinchilla→inch-style false positives on short keywords. */
ORG.disclosureKeywordMatches = function disclosureKeywordMatches(searchText, keyword) {
  const kw = String(keyword || '').trim().toLowerCase();
  if (!kw) return false;
  const search = String(searchText || '').toLowerCase();
  const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (kw.length <= 4) {
    return new RegExp(`\\b${escaped}s?\\b`, 'i').test(search);
  }
  return search.includes(kw);
};

ORG.disclosurePresetAnchor = function disclosurePresetAnchor(row) {
  const vid = String(row['Variant preset ID'] || row.variant_preset_id || '').trim();
  if (vid && vid.startsWith('uk-')) return vid;
  const coll = String(row.Collection || row.collection || '').toLowerCase();
  const cat = String(row['Product category'] || row.Type || '').toLowerCase();
  if (coll.includes('outerwear')) return 'uk-outerwear';
  if (coll.includes('dress')) return 'uk-dresses';
  if (coll.includes('tops') || coll.includes('shirts') || coll.includes('intimates')) return 'uk-shirts';
  if (coll.includes('pants') || coll.includes('bottoms')) {
    if (cat.includes('jean') || cat.includes('denim')) return 'uk-jeans';
    if (
      cat.includes('skirt') ||
      ((cat.includes('short') || /\bshorts\b/.test(cat)) &&
        !cat.includes('shirt') &&
        !cat.includes('sleeve'))
    ) {
      return 'uk-trousers';
    }
    return 'uk-pants';
  }
  if (cat.includes('pant') || cat.includes('trouser') || cat.includes('chino') || cat.includes('legging')) {
    if (cat.includes('jean') || (cat.includes('denim') && !cat.includes('jacket'))) return 'uk-jeans';
    return 'uk-pants';
  }
  if (coll.includes('shoe')) return 'uk-shoes';
  if (coll.includes('accessories')) return 'uk-bags';
  return '';
};

ORG.resolveDisclosureWithinPreset = function resolveDisclosureWithinPreset(searchText, presetId) {
  const rows = (ORG.DISCLOSURE_LIBRARY || []).filter(
    (r) => String(r.preset_id || '').trim() === presetId,
  );
  if (!rows.length) return null;
  let bestRow = null;
  let bestPriority = -1;
  for (const row of rows) {
    const kw = String(row.keyword || '').trim().toLowerCase();
    if (kw && !ORG.disclosureKeywordMatches(searchText, kw)) continue;
    const pri = parseInt(String(row.priority || '0'), 10);
    if (kw && pri > bestPriority) {
      bestPriority = pri;
      bestRow = row;
    }
  }
  if (bestRow) {
    return {
      presetId: String(bestRow.preset_id || '').trim(),
      disclosures: String(bestRow.disclosure_text || '').trim(),
    };
  }
  const sorted = rows.slice().sort(
    (a, b) => parseInt(String(b.priority || '0'), 10) - parseInt(String(a.priority || '0'), 10),
  );
  const pick = sorted.find((r) => String(r.keyword || '').trim()) || sorted[0];
  return {
    presetId: String(pick.preset_id || '').trim(),
    disclosures: String(pick.disclosure_text || '').trim(),
  };
};

ORG.isOuterwearDisclosureContext = function isOuterwearDisclosureContext(row, searchText) {
  const cat = String(row['Product category'] || row.Type || '').toLowerCase();
  const hay = `${cat} ${searchText}`.toLowerCase();
  return /\b(blazer|jacket|coat|outerwear|hoodie|parka|bomber|puffer|trucker|fleece)\b/.test(hay);
};

ORG.resolveDisclosureFromLibrary = function resolveDisclosureFromLibrary(searchText, variantProfile, row) {
  const search = String(searchText || '').toLowerCase();
  const profile = String(variantProfile || '').trim();
  const sheetRow = row && typeof row === 'object' ? row : {};
  const anchor = ORG.disclosurePresetAnchor(sheetRow);
  if (anchor) {
    const anchored = ORG.resolveDisclosureWithinPreset(searchText, anchor);
    if (anchored) return anchored;
  }
  const outerwearCtx = ORG.isOuterwearDisclosureContext(sheetRow, searchText);
  let bestRow = null;
  let bestPriority = -1;
  for (const libRow of ORG.DISCLOSURE_LIBRARY || []) {
    const kw = String(libRow.keyword || '').trim().toLowerCase();
    if (!kw || !ORG.disclosureKeywordMatches(search, kw)) continue;
    const presetId = String(libRow.preset_id || '').trim();
    if (outerwearCtx && presetId === 'uk-shirts' && ['shirt', 'blouse', 'tee'].includes(kw)) continue;
    if (
      outerwearCtx &&
      ['uk-trousers', 'uk-pants', 'uk-jeans'].includes(presetId) &&
      ['pant', 'pants', 'trouser', 'chino', 'jean', 'denim'].includes(kw)
    ) {
      continue;
    }
    const pri = parseInt(String(libRow.priority || '0'), 10);
    if (pri > bestPriority) {
      bestPriority = pri;
      bestRow = libRow;
    }
  }
  if (bestRow) {
    return {
      presetId: String(bestRow.preset_id || '').trim(),
      disclosures: String(bestRow.disclosure_text || '').trim(),
    };
  }
  const outerwearHint = /\b(blazer|jacket|coat|outerwear|hoodie|parka|bomber|puffer|trucker)\b/.test(
    search,
  );
  const byProfile =
    outerwearHint && profile === 'clothing_alpha'
      ? (ORG.DISCLOSURE_LIBRARY || []).find(
          (r) =>
            String(r.match_profile || '').trim() === profile &&
            String(r.preset_id || '').trim() === 'uk-outerwear',
        )
      : (ORG.DISCLOSURE_LIBRARY || []).find(
          (r) => String(r.match_profile || '').trim() === profile,
        );
  if (byProfile) {
    return {
      presetId: String(byProfile.preset_id || '').trim(),
      disclosures: String(byProfile.disclosure_text || '').trim(),
    };
  }
  const fallback =
    (ORG.DISCLOSURE_LIBRARY || []).find((r) => String(r.preset_id || '').trim() === 'uk-general') ||
    (ORG.DISCLOSURE_LIBRARY || [])[(ORG.DISCLOSURE_LIBRARY || []).length - 1];
  return {
    presetId: String(fallback?.preset_id || 'uk-general').trim(),
    disclosures: String(fallback?.disclosure_text || '').trim(),
  };
};

ORG.resolveDisclosures = function resolveDisclosures(row, listing) {
  const explicit = String(row.Disclosures || row.disclosures || '').trim();
  if (explicit) return explicit;
  const hay = ORG.buildTaxonomyHaystack(row, listing);
  const profile = String(row['Variant profile'] || row.variant_profile || '').trim();
  const hit = ORG.resolveDisclosureFromLibrary(hay, profile, row);
  return hit.disclosures || '';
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
    disclosures: ORG.resolveDisclosures(row, listing),
  };
};

/**
 * Build GraphQL request for taxonomy category + Disclosures metafield (post REST create).
 */
ORG.buildGraphqlEnrichment = function buildGraphqlEnrichment(row, productRestId, listing) {
  const productGid = ORG.productGid(productRestId);
  const categoryGid = ORG.resolveTaxonomyGid(row, listing);
  const disclosures = ORG.resolveDisclosures(row, listing);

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
