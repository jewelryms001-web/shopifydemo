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

  console.log('lookup title hint tests passed');
})();
