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

const unisexPick = resolveLookupGender(neutralPant, 'unisex');
assert.equal(unisexPick.canRun, true);
assert.equal(unisexPick.lookupGender, null);
assert.equal(unisexPick.audienceSource, 'manual');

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

  const everlaneFPuffer =
    'https://www.everlane.com/products/f-otwr-mlc-puff-sht-blk';
  const everlaneF = resolveLookupGender(everlaneFPuffer, 'auto');
  assert.equal(everlaneF.lookupGender, 'women');
  assert.equal(everlaneF.audienceSource, 'url');
  assert.equal(everlaneF.canRun, true);

  const { enrichment: puffPack, matched: puffMatch } = await computeProductEnrichment(
    everlaneFPuffer,
    { title: 'EverPuff™ Cloud Short Puffer | Black' },
  );
  assert.equal(puffMatch.detectedFromUrl, 'women');
  assert.equal(puffMatch.audienceSource, 'url');
  assert.equal(puffPack.Collection, 'womens-outerwear');
  assert.equal(puffPack['Prompt ID'], 'womens-outerwear-qa90');
  assert.match(puffPack['Shopify Category'] || '', /aa-1-10-2-9/);

  const { enrichment: evEnrich } = await computeProductEnrichment(everlaneMenSweater, {
    audienceGender: 'men',
  });
  assert.equal(evEnrich['Prompt ID'], 'mens-sweater-qa90');
  assert.match(evEnrich['Product category'] || '', /Men > Outerwear > Sweatshirt/);

  const everlaneWBlazer =
    'https://www.everlane.com/products/womens-oversized-blazer-stretch-linen-birch';
  const { enrichment: wBlazer, matched: wMatch } = await computeProductEnrichment(
    everlaneWBlazer,
    {
      audienceGender: 'women',
      title: 'The Oversized Blazer in Stretch Linen | Birch',
    },
  );
  assert.equal(wBlazer['Prompt ID'], 'womens-outerwear-qa90', 'Women > must not match men >');
  assert.match(wBlazer['Shopify Category'] || '', /aa-1-10-2-18/);
  assert.match(wBlazer['Product category'] || '', /Blazer/);
  assert.equal(wMatch.taxonomySource, 'keyword');
  assert.equal(wBlazer.Collection, 'womens-outerwear');
  assert.equal(wBlazer['Variant preset ID'], 'uk-outerwear');
  assert.equal(wBlazer['Disclosure preset ID'], 'uk-outerwear');
  assert.notEqual(wBlazer['Disclosure preset ID'], 'uk-shirts');

  const menSweaterSlug =
    'https://www.everlane.com/products/mens-organic-cotton-crew-sweater-navy';
  const { enrichment: menSw } = await computeProductEnrichment(menSweaterSlug, {
    audienceGender: 'men',
    title: 'The Organic Cotton Crew Sweater | Navy',
  });
  assert.equal(menSw['Prompt ID'], 'mens-sweater-qa90');
  assert.match(menSw['Shopify Category'] || '', /aa-1-13-12/);
  assert.equal(menSw.Collection, 'mens-sweaters');
  assert.equal(menSw['Variant preset ID'], 'uk-sweaters');
  assert.equal(menSw['Disclosure preset ID'], 'uk-sweaters');

  const womenSweaterSlug =
    'https://www.everlane.com/products/womens-cashmere-crew-sweater-navy';
  const { enrichment: wSw } = await computeProductEnrichment(womenSweaterSlug, {
    audienceGender: 'women',
    title: 'The Cashmere Crew Sweater | Navy',
  });
  assert.equal(wSw['Prompt ID'], 'womens-sweater-qa90');
  assert.match(wSw['Shopify Category'] || '', /aa-1-13-12/);
  assert.equal(wSw.Collection, 'womens-sweaters');
  assert.equal(wSw['Variant preset ID'], 'uk-sweaters');
  assert.equal(wSw['Disclosure preset ID'], 'uk-sweaters');
  assert.notEqual(wSw['Disclosure preset ID'], 'uk-outerwear');

  const merinoJkt = 'https://www.everlane.com/products/f-swtr-boi-jkt-dbl-hgry';
  const merinoDesc =
    'This slim-fitting felted merino jacket gives you options. Finished at mid-hip length for a neat fit over pants or skirts. Sweaters';
  const { enrichment: merino } = await computeProductEnrichment(merinoJkt, {
    audienceGender: 'women',
    title: 'Double-Collar Jacket in Luxe Merino | Heathered Mid-Grey',
    description: merinoDesc,
  });
  assert.match(merino['Product category'] || '', /Outerwear > Jacket/);
  assert.equal(merino.Collection, 'womens-outerwear');
  assert.equal(merino['Prompt ID'], 'womens-outerwear-qa90');
  assert.match(merino['Shopify Category'] || '', /aa-1-10-2-/);
  assert.doesNotMatch(merino['Shopify Category'] || '', /aa-1-13-12/);
  assert.equal(merino['Variant preset ID'], 'uk-outerwear');
  assert.equal(merino['Disclosure preset ID'], 'uk-outerwear');

  console.log('All audience-gender tests passed');
})();
