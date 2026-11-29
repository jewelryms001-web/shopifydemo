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

  console.log('everlane puffer QA tests passed');
})();