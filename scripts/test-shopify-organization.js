#!/usr/bin/env node
const ORG = require('./n8n-shopify-organization.js');

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const row = {
  'Product category': 'Women > Outerwear > Hoodie',
  Disclosures: '100% nylon shell. Machine wash cold.',
};
const listing = { collection: 'womens-outerwear', tags: 'hoodie, puff' };

const gid = ORG.resolveTaxonomyGid(row, listing);
assert(gid.includes('TaxonomyCategory'), 'hoodie maps to taxonomy gid');

const gql = ORG.buildGraphqlEnrichment(row, 12345, listing);
assert(!gql.skip, 'enrichment not skipped');
assert(gql.body.query.includes('productSet'), 'has category mutation');
assert(gql.body.query.includes('metafieldsSet'), 'has disclosures mutation');
assert(gql.body.variables.metafields[0].value.includes('nylon'), 'disclosures value');

const bare = ORG.buildGraphqlEnrichment({}, 1, {});
assert(!bare.skip, 'uk-general disclosure applies when sheet Disclosures empty');
assert(bare.body.query.includes('metafieldsSet'), 'disclosures mutation on bare row');

// Mango linen shirt — must be Shirts, NOT T-Shirts
const mangoRow = {
  'Product URL': 'https://shop.mango.com/us/en/p/men/shirts/linen/regular-fit-100-linen-shirt/37031400/51/00',
  'Product category': 'Men > Shirts > Linen',
};
const mangoListing = {
  title: "Men's Lightweight Linen Summer Shirt",
  tags: "men's shirt, linen weave, summer layering",
};
const mangoGid = ORG.resolveTaxonomyGid(mangoRow, mangoListing);
assert(mangoGid.endsWith('aa-1-13-7'), `linen shirt maps to Shirts, got ${mangoGid}`);

// t-shirt in tags must map to T-Shirts
const teeRow = { 'Product category': 'Men > Tops', tags: 'casual t-shirt' };
assert(ORG.resolveTaxonomyGid(teeRow, {}).endsWith('aa-1-13-8'), 't-shirt maps to T-Shirts');

// "shirt" substring inside "t-shirt" must not force Shirts when t-shirt present
const teeHay = ORG.buildTaxonomyHaystack({ tags: 'organic t-shirt' }, {});
assert(ORG.resolveTaxonomyGid({ tags: 'organic t-shirt' }, {}).endsWith('aa-1-13-8'), 't-shirt hay');

// Dress row with wrong Prompt Category ("shirts") must still map to Dresses
const dressRow = {
  'Product URL': 'https://www.blackhalo.com/products/652-lunara-maxi-dress',
  'Product category': 'Women > Dresses > Maxi',
  'Prompt Category': 'Women > shirts',
  Title: 'Polka Dot Maxi Dress for Women',
  Tags: "women's dresses, maxi style",
};
assert(
  ORG.resolveTaxonomyGid(dressRow, { title: 'Chic Polka Dot Maxi Dress' }).endsWith('aa-1-4'),
  'maxi dress maps to Dresses not Shirts',
);

const truckerRow = {
  'Product URL': 'https://www.fashionnova.com/products/mens-denim-trucker-jacket-light-blue',
  'Product category': 'Men > Outerwear > Jacket',
  Title: 'Mens Denim Trucker Jacket',
};
assert(
  ORG.resolveTaxonomyGid(truckerRow, {}).endsWith('aa-1-10-2-14'),
  'denim trucker maps to Trucker Jackets taxonomy',
);

const explicitGid = {
  'Shopify Category': 'gid://shopify/TaxonomyCategory/aa-1-10-2-14',
  'Product category': 'Women > Tops',
};
assert(
  ORG.resolveTaxonomyGid(explicitGid, {}).endsWith('aa-1-10-2-14'),
  'sheet Shopify Category GID wins over haystack',
);

// Stale women's lingerie GID on a men's linen shirt — n8n must ignore and use rules.
const everlaneBadGid = {
  'Product URL': 'https://www.everlane.com/products/mens-linen-ss-shirt-black',
  'Product category': 'Men > Shirts > Linen',
  'Target audience': 'Men',
  'Shopify Category': 'gid://shopify/TaxonomyCategory/aa-1-6-12',
  Title: "Men's Lightweight Linen Short-Sleeve Shirt in Black",
};
assert(
  ORG.resolveTaxonomyGid(everlaneBadGid, { title: everlaneBadGid.Title }).endsWith('aa-1-13-7'),
  'reject women undershirts GID for mens linen shirt',
);

console.log('All shopify-organization tests passed');
