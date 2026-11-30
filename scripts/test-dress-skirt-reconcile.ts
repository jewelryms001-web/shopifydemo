#!/usr/bin/env npx tsx
import assert from 'node:assert/strict';
import { computeProductEnrichment, reconcileDressSkirtCategory } from '../apps/portal/lib/lookup-enrich';

const skirtUrl = 'https://www.universalstandard.com/products/carla-ponte-skirt-black';

const storeSkirt = reconcileDressSkirtCategory(
  skirtUrl,
  'Women > Skirts > Casual',
  'Carla Ponte Skirt - Black',
  'Skirts',
);
assert.equal(storeSkirt.category, 'Women > Skirts > Casual');

const titleDress = reconcileDressSkirtCategory(
  skirtUrl,
  'Women > Skirts > Casual',
  'Carla Ponte Midi Dress - Black',
  'Skirts',
);
assert.equal(titleDress.category, 'Women > Dresses > Casual');

(async () => {
  const skirtPack = await computeProductEnrichment(skirtUrl, {
    title: 'Carla Ponte Skirt - Black',
    storeProductType: 'Skirts',
    audienceGender: 'women',
  });
  assert.equal(skirtPack.matched.promptId, 'womens-skirt-qa90');
  assert.equal(skirtPack.enrichment.Collection, 'womens-bottoms');

  const dressOverride = await computeProductEnrichment(skirtUrl, {
    title: 'Carla Ponte Midi Dress - Black',
    storeProductType: 'Skirts',
    audienceGender: 'women',
  });
  assert.equal(dressOverride.matched.promptId, 'womens-dress-qa90');
  assert.equal(dressOverride.enrichment.Collection, 'womens-dresses');
  assert.match(dressOverride.matched.garmentReconcileNote || '', /dress/i);

  console.log('dress-skirt reconcile tests passed');
})();