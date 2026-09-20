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

console.log('All shopify-organization tests passed');
