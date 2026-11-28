#!/usr/bin/env npx tsx
import assert from 'node:assert/strict';
import { computeProductEnrichment } from '../apps/portal/lib/lookup-enrich';
import { resolveLookupGender } from '../apps/portal/lib/audience-gender';

const neutralPant =
  'https://www.fashionnova.com/products/high-waist-baggy-straight-denim-pant-light-blue';

const auto = resolveLookupGender(neutralPant, 'auto');
assert.equal(auto.canRun, false);
assert.equal(auto.ambiguous, true);

const men = resolveLookupGender(neutralPant, 'men');
assert.equal(men.canRun, true);
assert.equal(men.lookupGender, 'men');

(async () => {
  const { enrichment, matched } = await computeProductEnrichment(neutralPant, {
    audienceGender: 'men',
  });
  assert.match(enrichment['Product category'] || '', /Men > (Pants|Jeans)/);
  assert.equal(enrichment.Collection, 'mens-pants');
  assert.equal(matched.audienceSource, 'manual');
  assert.equal(matched.genderAmbiguous, false);

  const womensUrl = 'https://shop.mango.com/us/en/p/women/jeans/straight-jeans';
  const fromUrl = resolveLookupGender(womensUrl, 'auto');
  assert.equal(fromUrl.lookupGender, 'women');
  assert.equal(fromUrl.audienceSource, 'url');

  const everlaneMenSweater =
    'https://www.everlane.com/products/m-swtr-apc-pull-ls-dgrn';
  const everlaneMen = resolveLookupGender(everlaneMenSweater, 'auto');
  assert.equal(everlaneMen.lookupGender, 'men');
  assert.equal(everlaneMen.audienceSource, 'url');

  const { enrichment: evEnrich } = await computeProductEnrichment(everlaneMenSweater, {
    audienceGender: 'men',
  });
  assert.equal(evEnrich['Prompt ID'], 'mens-knit-qa90');
  assert.match(evEnrich['Product category'] || '', /Men > Outerwear > Sweatshirt/);

  console.log('All audience-gender tests passed');
})();
