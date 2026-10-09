#!/usr/bin/env node
/**
 * Tests for scripts/n8n-shopify-variants.js
 */
const VARIANTS = require('./n8n-shopify-variants.js');

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

// VariantLibrary option config — UK shirts 6 sizes × 10 colors
const ukShirtRow = {
  'Option 1 name': 'Size',
  'Option 1 values': 'XS,S,M,L,XL,XXL',
  'Option 2 name': 'Color',
  'Option 2 values': 'Black,Navy,White,Grey,Beige,Red,Olive,Tan,Blue,Burgundy',
  'Scraped variants': '',
};
const ukBuilt = VARIANTS.buildVariantRows(ukShirtRow);
assert(ukBuilt.source === 'library', 'library source');
assert(ukBuilt.rows.length === 60, `uk-shirts 6×10 = 60 (got ${ukBuilt.rows.length})`);

// UK jeans — 3-option cartesian
const ukJeansRow = {
  'Option 1 name': 'Waist',
  'Option 1 values': '30,32,34',
  'Option 2 name': 'Length',
  'Option 2 values': '30,32',
  'Option 3 name': 'Color',
  'Option 3 values': 'Black,Indigo',
  'Scraped variants': '',
};
const jeansBuilt = VARIANTS.buildVariantRows(ukJeansRow);
assert(jeansBuilt.rows.length === 12, `jeans 3×2×2 = 12 (got ${jeansBuilt.rows.length})`);

// US shoes — custom option names Shopify accepts
const usShoesRow = {
  'Option 1 name': 'US Size',
  'Option 1 values': '8,9,10',
  'Option 2 name': 'Color',
  'Option 2 values': 'Black,White',
  'Scraped variants': '',
};
const shoesBuilt = VARIANTS.buildVariantRows(usShoesRow);
assert(shoesBuilt.rows.length === 6, `us-shoes 3×2 = 6 (got ${shoesBuilt.rows.length})`);

// Sell colors picker limits library matrix
const sellColorsRow = {
  ...ukShirtRow,
  Colors: 'Black,Navy',
};
const sellBuilt = VARIANTS.buildVariantRows(sellColorsRow);
assert(sellBuilt.rows.length === 12, `sell colors 6×2 = 12 (got ${sellBuilt.rows.length})`);

// Scraped variants beat library
const scrapedRow = {
  'Option 1 name': 'Size',
  'Option 1 values': 'XS,S,M,L,XL,XXL',
  'Option 2 name': 'Color',
  'Option 2 values': 'Black,Navy,White,Grey,Beige,Red,Olive,Tan,Blue,Burgundy',
  'Scraped variants': JSON.stringify([
    { size: 'M', color: 'Navy' },
    { size: 'L', color: 'White' },
  ]),
};
const scrapedBuilt = VARIANTS.buildVariantRows(scrapedRow);
const scrapedPayload = VARIANTS.buildShopifyPayload(scrapedRow, { title: 't', description_html: '', tags: '', collection: '' });
assert(scrapedPayload.variant_build_source === 'scrape', 'scrape source label');
assert(scrapedPayload.scrape_variant_row_count > 0, 'scrape row count');
assert(scrapedBuilt.source === 'scraped', 'scraped wins');
assert(scrapedBuilt.rows.length === 2, 'uses scraped only');

// Everlane-style: site sells one colour per product, scrape returns sizes only
const sizeOnlyRow = {
  'Option 1 name': 'Size',
  'Option 1 values': 'XS,S,M,L',
  'Option 2 name': 'Color',
  'Option 2 values': 'Black,Navy,White',
  Colors: 'Ponderosa Pine',
  'Scraped variants': JSON.stringify([
    { size: 'XS', color: '', option1: 'XS' },
    { size: 'S', color: '', option1: 'S' },
  ]),
};
const sizeOnlyBuilt = VARIANTS.buildVariantRows(sizeOnlyRow);
assert(sizeOnlyBuilt.source === 'scraped', 'size-only scrape still wins');
assert(sizeOnlyBuilt.rows.length === 2, 'no colour multiplication');
assert(sizeOnlyBuilt.rows[0].option2 === 'Ponderosa Pine', 'single sheet colour applied');
assert(sizeOnlyBuilt.scrapedOptionNames[0] === 'Size', 'sizes named Size');
assert(sizeOnlyBuilt.scrapedOptionNames[1] === 'Color', 'colour named Color');

// "Chinchilla" must not be misread as Length (substring "inch")
const chinchillaRow = {
  Colors: 'Chinchilla Chambray',
  'Scraped variants': JSON.stringify([
    { size: 'M', color: 'Chinchilla Chambray', option1: 'M', option2: null },
  ]),
};
const chinchillaBuilt = VARIANTS.buildVariantRows(chinchillaRow);
assert(chinchillaBuilt.scrapedOptionNames[1] === 'Color', 'Chinchilla Chambray is Color not Length');

// Generic 10-colour preset must not be invented onto scraped rows
const genericColorsRow = {
  ...sizeOnlyRow,
  Colors: 'Black,Navy,White,Grey,Beige,Red,Olive,Tan,Blue,Burgundy',
};
const genericBuilt = VARIANTS.buildVariantRows(genericColorsRow);
assert(genericBuilt.rows.every((r) => !r.option2), 'no fake colour from generic preset');

const listing = { title: 'Test Shirt', description_html: '<p>x</p>', tags: 'shirt', collection: 'mens-shirts' };

// Universal Standard–style inclusive sizes (must not become two "Color" options)
const usRow = {
  Colors: 'Black',
  'Scraped variants': JSON.stringify([
    { size: '4XS_00-0', color: 'Black', option1: '4XS_00-0', option2: 'Black', price: '138.00' },
    { size: 'M_18-20', color: 'Black', option1: 'M_18-20', option2: 'Black', price: '138.00' },
    { size: '4XL_38-40', color: 'Black', option1: '4XL_38-40', option2: 'Black', price: '138.00' },
  ]),
};
const usBuilt = VARIANTS.buildVariantRows(usRow);
assert(usBuilt.scrapedOptionNames[0] === 'Size', `US size slot 0 (got ${usBuilt.scrapedOptionNames[0]})`);
assert(usBuilt.scrapedOptionNames[1] === 'Color', `US color slot 1 (got ${usBuilt.scrapedOptionNames[1]})`);
const usPayload = VARIANTS.buildShopifyPayload(
  {
    ...usRow,
    'Product category': 'Women > Pants > Casual',
    Price: '138.00',
    SKU: 'WOCA-TEST01',
    Vendor: 'Universal Standard',
  },
  listing,
);
const usOpts = usPayload.shopify_payload.product.options;
assert(usOpts[0].name === 'Size' && usOpts[1].name === 'Color', 'Shopify options Size + Color');
assert(
  usOpts[0].name !== usOpts[1].name,
  'no duplicated option name',
);

// Full Shopify payload with dynamic option names
const payload = VARIANTS.buildShopifyPayload(
  {
    ...ukShirtRow,
    'Product category': 'Men > Shirts > Casual',
    'Variant preset ID': 'uk-shirts',
    Price: '49.99',
    'Inventory quantity': 60,
    SKU: 'SHRT-001',
    Vendor: 'Mango',
  },
  listing,
);
assert(payload.multi_variant === true, 'multi variant');
assert(payload.used_library === true, 'from library');
assert(payload.variant_build_source === 'portal_preset', 'portal sheet source label');
assert(payload.portal_variant_preset?.option_1?.name === 'Size', 'portal preset snapshot');
assert(payload.shopify_payload.product.options[0].name === 'Size', 'dynamic option1 name');
assert(payload.shopify_payload.product.options[1].name === 'Color', 'dynamic option2 name');
assert(payload.variant_count === 60, '60 variants');

// sheet-variant-library uk-jeans: 6×3×3 = 54 (under REST limit)
const csvJeansRow = {
  'Option 1 name': 'Waist',
  'Option 1 values': '28,30,32,34,36,38',
  'Option 2 name': 'Length',
  'Option 2 values': '30,32,34',
  'Option 3 name': 'Color',
  'Option 3 values': 'Black,Indigo,Stone',
  'Variant profile': 'clothing_numeric',
  'Scraped variants': '',
};
const csvJeansBuilt = VARIANTS.buildVariantRows(csvJeansRow);
assert(csvJeansBuilt.rows.length === 54, `uk-jeans csv 6×3×3 = 54 (got ${csvJeansBuilt.rows.length})`);

// Legacy 10-colour preset still capped at REST 100
const tenColorJeansRow = {
  ...csvJeansRow,
  'Option 3 values': 'Black,Indigo,Khaki,Stone,Grey,Brown,Navy,Olive,Tan,White',
};
const tenColorPayload = VARIANTS.buildShopifyPayload(
  { ...tenColorJeansRow, Price: '111.95', SKU: 'WOST-TB9EBL', Vendor: 'Fashion Nova' },
  listing,
);
assert(
  tenColorPayload.variant_count <= VARIANTS.REST_MAX_VARIANTS,
  `capped jeans <= 100 (got ${tenColorPayload.variant_count})`,
);
assert(tenColorPayload.variant_capped === true, 'cap flag set');

// Fashion Nova single-colour URL — one colour, not full 10-colour preset
const fnRow = {
  ...csvJeansRow,
  source_product_url:
    'https://www.fashionnova.com/products/unbothered-queen-ripped-straight-leg-jeans?color=vintage-wash',
  'Source Title':
    'Buy Unbothered Queen Ripped Straight Leg Jeans in Vintage Wash from Fashion Nova.',
};
// CSV uk-jeans has 3 sell colours — portal path keeps them even with ?color= URL
const fnBuilt = VARIANTS.buildVariantRows(fnRow);
assert(fnBuilt.rows.length === 54, `FN with 3-colour preset = 54 (got ${fnBuilt.rows.length})`);

const fnTenColorRow = {
  ...fnRow,
  'Option 3 values': 'Black,Indigo,Khaki,Stone,Grey,Brown,Navy,Olive,Tan,White',
};
const fnTenBuilt = VARIANTS.buildVariantRows(fnTenColorRow);
assert(fnTenBuilt.rows.length === 18, `FN 10-colour preset + URL → 1 colour (got ${fnTenBuilt.rows.length})`);

// Portal already set 3 sell colours — URL slug must not collapse preset
const portalColorsRow = {
  ...fnRow,
  Colors: 'Black,Indigo,Stone',
};
const portalBuilt = VARIANTS.buildVariantRows(portalColorsRow);
assert(portalBuilt.rows.length === 54, 'portal 3 colours kept (54 variants)');
assert(portalBuilt.rows.every((r) => ['Black', 'Indigo', 'Stone'].includes(r.option3)), 'sell colours');

// Scrape [] or junk → preset from Option columns
const emptyScrapeRow = {
  ...csvJeansRow,
  'Scraped variants': '[]',
};
assert(VARIANTS.buildVariantRows(emptyScrapeRow).rows.length === 54, 'empty scrape uses preset');

const junkScrapeRow = {
  ...csvJeansRow,
  'Scraped variants': JSON.stringify([{}, { size: '' }]),
};
assert(VARIANTS.buildVariantRows(junkScrapeRow).source === 'library', 'junk scrape falls back to library');

// Portal qty is stock on every scraped variant, not a total split across them.
const everlaneSizes = ['XS', 'S', 'M', 'L', 'XL', 'XXL'].map((size) => ({
  size,
  color: 'Bone Plaid',
  option1: size,
  price: '69.00',
  inventory_quantity: 1,
}));
const eachPayload = VARIANTS.buildShopifyPayload(
  {
    Price: '55.00',
    'Inventory quantity': 5,
    SKU: 'MELI-9WFNL4',
    Colors: 'Bone Plaid',
    'Scraped variants': JSON.stringify(everlaneSizes),
  },
  listing,
);
assert(eachPayload.variant_count === 6, `all 6 scraped sizes (got ${eachPayload.variant_count})`);
assert(eachPayload.variant_source === 'scraped', 'scraped sizes kept');
assert(
  eachPayload.inventory_updates.every((u) => u.inventory_quantity === 5),
  'qty 5 on every variant',
);
assert(
  eachPayload.shopify_payload.product.variants.every((v) => v.price === '55.00'),
  'one sell price on every variant',
);

const defaultQty = VARIANTS.buildShopifyPayload(
  {
    SKU: 'MELI-9WFNL4',
    'Scraped variants': JSON.stringify(everlaneSizes.slice(0, 2)),
    'Competitor price': '69',
  },
  listing,
);
assert(
  defaultQty.inventory_updates.every((u) => u.inventory_quantity === 5),
  'empty inventory defaults to 5 each',
);
assert(defaultQty.shopify_payload.product.variants[0].price === '69.00', 'blank sell price uses competitor price');

const zeroQty = VARIANTS.buildShopifyPayload(
  {
    'Inventory quantity': 0,
    SKU: 'MELI-9WFNL4',
    'Scraped variants': JSON.stringify(everlaneSizes.slice(0, 2)),
  },
  listing,
);
assert(
  zeroQty.inventory_updates.every((u) => u.inventory_quantity === 0),
  'explicit 0 stays 0 on each variant',
);

console.log('All shopify-variants tests passed');
