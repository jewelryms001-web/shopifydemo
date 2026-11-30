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

const shirtsParent = describeTaxonomyGid('gid://shopify/TaxonomyCategory/aa-1-13-7');
assert.ok(shirtsParent);
assert.equal(shirtsParent!.name, 'Shirts');
assert.ok(shirtsParent!.fullName.includes('Clothing Tops'));

const everlane =
  'https://www.everlane.com/products/mens-linen-ss-shirt-black Men > Shirts > Linen mens linen ss shirt';
const everHit = suggestTaxonomyFromIndex(everlane, 'men');
assert.ok(everHit);
assert.notEqual(everHit!.id, 'aa-1-6-12', 'must not pick women undershirts for men linen shirt');

import { taxonomyGidAllowedForAudience } from '../apps/portal/lib/taxonomy-suggest';
assert.equal(
  taxonomyGidAllowedForAudience('gid://shopify/TaxonomyCategory/aa-1-6-12', 'men'),
  false,
);
assert.equal(
  taxonomyGidAllowedForAudience('gid://shopify/TaxonomyCategory/aa-1-13-7', 'men'),
  true,
);

import { computeProductEnrichment } from '../apps/portal/lib/lookup-enrich';

computeProductEnrichment(
  'https://www.everlane.com/products/womens-organic-cotton-field-jacket-coffee-bean',
  {
    audienceGender: 'women',
    title: 'Organic Cotton Twill Field Jacket | Coffee Bean',
  },
)
  .then(({ enrichment, matched }) => {
    assert.match(enrichment['Shopify Category'] || '', /aa-1-10-2-13/);
    assert.equal(matched.taxonomySource, 'keyword');
    assert.equal(enrichment['Variant preset ID'], 'uk-outerwear');
    assert.equal(enrichment['Disclosure preset ID'], 'uk-outerwear');
    console.log('All taxonomy-suggest tests passed');
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
