#!/usr/bin/env npx tsx
import assert from 'node:assert/strict';
import { computeProductEnrichment } from '../apps/portal/lib/lookup-enrich';

const puffUrl = 'https://www.everlane.com/products/f-otwr-mlc-puff-sht-blk';
const sourceTitle = 'EverPuff™ Cloud Short Puffer | Black';
const sourceDesc =
  'This short puffer features a hidden zipper and snap front, cinched internal cuffs, and adjustable cords at the hood and hem to help hold in heat.';

(async () => {
  const pack = await computeProductEnrichment(puffUrl, {
    title: sourceTitle,
    description: sourceDesc,
  });

  assert.equal(pack.enrichment['Prompt ID'], 'womens-outerwear-qa90');
  assert.match(pack.enrichment.Type, /Puffer/i);
  assert.equal(pack.enrichment.Collection, 'womens-outerwear');
  assert.match(pack.enrichment['Shopify Category'] || '', /aa-1-10-2-9/);

  const promptDesc = pack.enrichment['Prompt Description'] || '';
  assert.match(promptDesc, /puffer/i);
  assert.match(promptDesc, /linen blazer|NOT linen/i);
  assert.match(promptDesc, /FAIL_COPY|6\+ consecutive/i);
  assert.match(promptDesc, /Everlane outerwear facts/i);
  assert.match(promptDesc, /hold in heat|funnel neck/i);

  const tencelBlazer = await computeProductEnrichment(
    'https://www.everlane.com/products/womens-tencel-double-breasted-blazer-heather-steel',
    {
      audienceGender: 'women',
      title: 'Double-Breasted Blazer in Light Gray Stripes',
    },
  );
  assert.equal(tencelBlazer.matched.promptId, 'womens-outerwear-qa90');
  assert.match(tencelBlazer.enrichment['Prompt Description'] || '', /FAIL_COPY|Double-Breasted Blazer/i);
  assert.match(tencelBlazer.enrichment['Prompt Description'] || '', /Everlane outerwear facts/i);

  const longLiner = await computeProductEnrichment(
    'https://www.everlane.com/products/womens-renew-long-liner-black',
    {
      audienceGender: 'women',
      title: 'The ReNew Long Liner | Black',
      description: 'Crew neck long liner recycled nylon',
    },
  );
  assert.equal(longLiner.matched.promptId, 'womens-outerwear-qa90', longLiner.matched.promptId);
  assert.equal(longLiner.enrichment.Collection, 'womens-outerwear');
  assert.match(longLiner.enrichment['Prompt Description'] || '', /NOT a t-shirt|long liner/i);

  console.log('everlane puffer QA tests passed');
})();