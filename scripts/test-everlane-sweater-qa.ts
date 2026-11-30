#!/usr/bin/env npx tsx
import assert from 'node:assert/strict';
import { computeProductEnrichment } from '../apps/portal/lib/lookup-enrich';

const everlaneCashmereCrew =
  'https://www.everlane.com/products/f-swtr-ecm-cr-ls-obstrip';
const sourceTitle = 'The Cashmere Crew | Soft Stripe';

(async () => {
  const pack = await computeProductEnrichment(everlaneCashmereCrew, {
    title: sourceTitle,
    description: 'Our best-selling cashmere crew with a doubled neckline.',
  });

  assert.equal(pack.matched.promptId, 'womens-sweater-qa90');
  assert.equal(pack.enrichment.Collection, 'womens-sweaters');
  assert.match(pack.enrichment.Type, /Sweater/i);
  assert.ok(
    pack.matched.everlaneSlugTokens.includes('swtr'),
    'expected swtr slug token',
  );

  const promptDesc = pack.enrichment['Prompt Description'] || '';
  assert.match(promptDesc, /cashmere/i, 'prompt should require cashmere fact');
  assert.match(promptDesc, /cardigan/i, 'prompt should forbid cardigan on crew');
  assert.match(promptDesc, /FAIL_COPY|6\+ consecutive/i);
  assert.match(promptDesc, /stripe/i);

  const menSwtr = await computeProductEnrichment(
    'https://www.everlane.com/products/m-swtr-ecm-cr-ls-dgrn',
    { title: 'The Cashmere Crew Sweater' },
  );
  assert.equal(menSwtr.matched.promptId, 'mens-sweater-qa90');
  assert.match(menSwtr.enrichment['Prompt Description'] || '', /cashmere/i);

  const halfZip = await computeProductEnrichment(
    'https://www.everlane.com/products/f-swtr-boi-hzip-ls-pch',
    { title: 'The Half-Zip Sweater in Luxe Merino | Pale Peach' },
  );
  assert.equal(halfZip.matched.promptId, 'womens-sweater-qa90');
  const halfDesc = halfZip.enrichment['Prompt Description'] || '';
  assert.match(halfDesc, /half-zip/i, 'half-zip fact required for hzip slug');
  assert.match(halfDesc, /merino/i, 'merino fact required for Luxe Merino title');
  assert.match(halfDesc, /NOT full-zip/i);

  const boxyCrew = await computeProductEnrichment(
    'https://www.everlane.com/products/womens-cashmere-boxy-crew-sweater-centaurea-blue',
    {
      title: 'The Boxy Crew in Cashmere | Centaurea Blue',
      description:
        'GRS-certified recycled cashmere and Good Cashmere Standard®-certified cashmere blend.',
    },
  );
  assert.equal(boxyCrew.matched.promptId, 'womens-sweater-qa90');
  assert.ok(boxyCrew.matched.everlaneSlugTokens.length > 0, 'readable sweater slug should set Everlane tokens');
  const boxyDesc = boxyCrew.enrichment['Prompt Description'] || '';
  assert.match(boxyDesc, /boxy|Boxy Crew/i, 'boxy crew copy guard');
  assert.match(
    boxyDesc,
    /do NOT name GRS|FORBIDDEN certification|Good Cashmere Standard/i,
    'sustainability — no cert chains in listing',
  );

  const fullZipCotton = await computeProductEnrichment(
    'https://www.everlane.com/products/f-swtr-cty-fzip-ls-cab',
    {
      title: 'The Full-Zip Sweater in Everyday Cotton | Cabernet',
      description:
        'We took our best-selling Half Zip style and made a full zip version. Same iconic rib stitch texture, now in a cropped silhouette.',
    },
  );
  assert.equal(fullZipCotton.matched.promptId, 'womens-sweater-qa90');
  const fzipDesc = fullZipCotton.enrichment['Prompt Description'] || '';
  assert.match(fzipDesc, /Everyday Cotton|cty slug/i);
  assert.match(fzipDesc, /FORBIDDEN.*Full-Zip Sweater/i);
  assert.match(fzipDesc, /best-selling Half Zip/i);

  const ragCardigan = await computeProductEnrichment(
    'https://www.everlane.com/products/f-swtr-apc-cdgn-rag-amb',
    {
      title: 'Ribbed Cropped Cardigan in Alpaca | Heathered Amber',
      description:
        'This alpaca crew neckline cardigan pairs a boxy fit with a cropped length that hits at the high hip.',
    },
  );
  assert.equal(ragCardigan.matched.promptId, 'womens-sweater-qa90');
  const ragDesc = ragCardigan.enrichment['Prompt Description'] || '';
  assert.match(ragDesc, /Raglan alpaca|rag token/i);
  assert.match(ragDesc, /high hip|mid-rise/i);

  console.log('everlane sweater QA tests passed');
})();