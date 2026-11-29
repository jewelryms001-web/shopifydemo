#!/usr/bin/env npx tsx
import assert from 'node:assert/strict';
import { computeProductEnrichment } from '../apps/portal/lib/lookup-enrich';

const vagueUrl = 'https://www.fashionnova.com/products/cd-13677?color=chocolate';
const title = 'Controlled Desires Long Sleeve Blouse';

(async () => {
  const without = await computeProductEnrichment(vagueUrl, { audienceGender: 'women' });
  const withTitle = await computeProductEnrichment(vagueUrl, {
    audienceGender: 'women',
    title,
  });

  assert.equal(without.enrichment.Type, '', 'vague slug alone should not guess type');
  assert.ok(withTitle.enrichment.Collection.includes('womens'), 'title hint should resolve collection');
  assert.match(withTitle.enrichment.Type, /Blouse|Top/i);
  assert.equal(withTitle.enrichment['Source Title'], title);
  assert.ok(withTitle.matched.searchText.includes('Blouse'));

  const mateUrl = 'https://matethelabel.com/products/organic-pima-classic-tee-white';
  const mateTitle = 'Organic Pima Classic Tee';
  const mateDesc =
    'A timeless everyday tee crafted from Pima Cotton. Essential, elevated. Dress Code Regenerative Organic Certified® Pima cotton.';
  const matePeek = await computeProductEnrichment(mateUrl, {
    audienceGender: 'women',
    title: mateTitle,
    description: mateDesc,
  });
  assert.match(matePeek.enrichment.Type, /T-Shirt|Top/i);
  assert.equal(matePeek.enrichment.Collection, 'womens-tees');
  assert.equal(matePeek.matched.categoryFromDescription, false);
  assert.equal(matePeek.matched.productTypeRule?.keyword, 'tee');

  const matePantUrl = 'https://matethelabel.com/products/organic-fleece-relaxed-pocket-sweatpant-black';
  const matePantTitle = 'Organic Fleece Relaxed Pocket Sweatpant';
  const matePantDesc =
    'Our bestselling sweatpant, updated with pockets and made from ultra-soft organic cotton fleece.';
  const matePant = await computeProductEnrichment(matePantUrl, {
    audienceGender: 'women',
    title: matePantTitle,
    description: matePantDesc,
  });
  assert.match(matePant.enrichment.Type, /Pants/i);
  assert.equal(matePant.enrichment.Collection, 'womens-bottoms');
  assert.equal(matePant.matched.productTypeRule?.keyword, 'sweatpant');
  assert.equal(matePant.matched.promptId, 'womens-trouser-qa90');
  assert.equal(
    matePant.enrichment['Variant preset ID'],
    'uk-trousers',
    'women’s pants should not use uk-shirts',
  );
  assert.equal(matePant.enrichment['Disclosure preset ID'], 'uk-trousers');

  const everlaneBarrel =
    'https://www.everlane.com/products/womens-anywhere-barrel-pant-black';
  const everlaneBarrelPack = await computeProductEnrichment(everlaneBarrel, {
    audienceGender: 'women',
    title: 'The Anywhere Barrel Pant | Black',
  });
  assert.equal(everlaneBarrelPack.enrichment.Collection, 'womens-bottoms');
  assert.equal(everlaneBarrelPack.enrichment['Variant preset ID'], 'uk-trousers');
  assert.equal(everlaneBarrelPack.enrichment['Disclosure preset ID'], 'uk-trousers');
  assert.equal(everlaneBarrelPack.matched.promptId, 'womens-trouser-qa90');

  const usUrl =
    'https://www.universalstandard.com/products/carol-high-rise-super-stretch-jeans-after-hours';
  const usPack = await computeProductEnrichment(usUrl, { audienceGender: 'women' });
  assert.equal(usPack.enrichment.Vendor, 'Universal Standard');
  assert.equal(usPack.matched.vendor?.domain, 'universalstandard.com');

  const skimsUrl = 'https://skims.com/en-bd/products/cotton-jersey-long-sleeve-t-shirt-merlot';
  const skimsTitle = 'COTTON JERSEY LONG SLEEVE T-SHIRT | MERLOT';
  const skims = await computeProductEnrichment(skimsUrl, {
    audienceGender: 'women',
    title: skimsTitle,
    description: 'stretch-cotton jersey tee',
  });
  assert.equal(skims.enrichment.Collection, 'womens-tees');
  assert.equal(skims.matched.promptId, 'womens-tee-qa90');
  assert.notEqual(skims.matched.collectionRule?.keyword, 'shirt');

  console.log('lookup title hint tests passed');
})();
