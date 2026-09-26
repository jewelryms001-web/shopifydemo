#!/usr/bin/env npx tsx
import assert from 'node:assert/strict';
import { suggestTaxonomyFromIndex, describeTaxonomyGid } from '../apps/portal/lib/taxonomy-suggest';

const trucker =
  'https://www.fashionnova.com/products/mens-denim-trucker-jacket Men > Outerwear > Jacket';
const hit = suggestTaxonomyFromIndex(trucker, 'men');
assert.ok(hit);
assert.equal(hit!.id, 'aa-1-10-2-14');
assert.match(hit!.name, /Trucker/i);

const pants = 'baggy straight denim pant Men > Pants > Casual';
const pantsHit = suggestTaxonomyFromIndex(pants, 'men');
assert.ok(pantsHit);
assert.ok(['Jeans', 'Trousers', 'Chinos', 'Joggers'].includes(pantsHit!.name));

const desc = describeTaxonomyGid('gid://shopify/TaxonomyCategory/aa-1-10-2-14');
assert.ok(desc);
assert.match(desc!.name, /Trucker/i);
assert.ok(desc!.fullName.includes('Outerwear'));

console.log('All taxonomy-suggest tests passed');
