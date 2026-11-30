#!/usr/bin/env npx tsx
import assert from 'node:assert/strict';
import { computeProductEnrichment } from '../apps/portal/lib/lookup-enrich';

const vestUrl =
  'https://www.universalstandard.com/products/edwin-denim-look-vest-espresso';
const vestTitle = 'Edwin Denim Look Vest - Espresso';
const vestPeek =
  'Based on our best selling Hanover Linen Blend Vest, the Edwin Denim Vest functions as both a vest and a top.';

(async () => {
  const pack = await computeProductEnrichment(vestUrl, {
    audienceGender: 'women',
    title: vestTitle,
    description: vestPeek,
  });
  assert.equal(pack.enrichment['Product category'], 'Women > Outerwear > Jacket');
  assert.equal(pack.enrichment.Collection, 'womens-outerwear');
  assert.equal(pack.matched.promptId, 'womens-outerwear-qa90');
  assert.equal(pack.matched.variantPresetId, 'uk-outerwear');
  assert.equal(pack.matched.disclosurePresetId, 'uk-outerwear');
  assert.notEqual(pack.matched.promptId, 'womens-jeans-qa90');

  // Real jeans slug should still route to bottoms.
  const jeansPack = await computeProductEnrichment(
    'https://www.universalstandard.com/products/perfect-jean-straight-espresso',
    { audienceGender: 'women', title: 'Perfect Jean Straight - Espresso' },
  );
  assert.match(jeansPack.enrichment['Product category'] || '', /jean/i);
  assert.equal(jeansPack.matched.promptId, 'womens-jeans-qa90');

  console.log('edwin-vest lookup tests passed');
})();