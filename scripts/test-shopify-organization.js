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

const skip = ORG.buildGraphqlEnrichment({}, 1, {});
assert(skip.skip, 'skips when empty');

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
assert(mangoGid.endsWith('aa-1-13-8'), `linen shirt maps to Shirts, got ${mangoGid}`);

// t-shirt in tags must map to T-Shirts
const teeRow = { 'Product category': 'Men > Tops', tags: 'casual t-shirt' };
assert(ORG.resolveTaxonomyGid(teeRow, {}).endsWith('aa-1-13-7'), 't-shirt maps to T-Shirts');

// "shirt" substring inside "t-shirt" must not force Shirts when t-shirt present
const teeHay = ORG.buildTaxonomyHaystack({ tags: 'organic t-shirt' }, {});
assert(ORG.resolveTaxonomyGid({ tags: 'organic t-shirt' }, {}).endsWith('aa-1-13-7'), 't-shirt hay');

console.log('All shopify-organization tests passed');
