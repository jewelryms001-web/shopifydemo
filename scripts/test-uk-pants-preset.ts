#!/usr/bin/env npx tsx
import assert from 'node:assert/strict';
import { computeProductEnrichment } from '../apps/portal/lib/lookup-enrich';

const svrnPants =
  'https://www.svrn.com/collections/new-arrivals-men/products/homme-plisse-issey-miyake-mc-november-pants-in-shadow-navy-fw26-svrn';

(async () => {
  const pack = await computeProductEnrichment(svrnPants, {
    audienceGender: 'men',
    title: 'MC November Pants in Shadow Navy',
    description: "Men's Pants pleated polyester elasticated waist",
  });
  assert.equal(pack.enrichment['Product category'], 'Men > Pants > Casual');
  assert.equal(pack.enrichment.Collection, 'mens-pants');
  assert.equal(pack.matched.promptId, 'mens-pants-qa90');
  assert.equal(pack.enrichment['Variant preset ID'], 'uk-pants');
  assert.equal(pack.enrichment['Disclosure preset ID'], 'uk-pants');
  assert.equal(pack.matched.vendor?.vendor, 'SVRN');
  assert.notEqual(pack.enrichment['Variant preset ID'], 'uk-trousers');

  const skirtPack = await computeProductEnrichment(
    'https://www.universalstandard.com/products/carla-ponte-skirt-black',
    { audienceGender: 'women', title: 'Carla Ponte Skirt - Black' },
  );
  assert.equal(skirtPack.enrichment['Variant preset ID'], 'uk-trousers');

  console.log('uk-pants preset tests passed');
})();