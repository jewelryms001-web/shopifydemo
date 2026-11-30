#!/usr/bin/env npx tsx
import assert from 'node:assert/strict';
import { computeProductEnrichment } from '../apps/portal/lib/lookup-enrich';
import { resolveEverlaneSlugHints } from '../apps/portal/lib/everlane-slug-hints';

(async () => {
  const barrel = await computeProductEnrichment(
    'https://www.everlane.com/products/womens-barrel-pant-organic-cotton-sateen-black',
    {
      audienceGender: 'women',
      title: "Women's Barrel Pant in Black Organic Cotton",
    },
  );
  assert.equal(barrel.matched.promptId, 'womens-trouser-qa90');
  assert.equal(barrel.enrichment.Collection, 'womens-bottoms');
  assert.equal(barrel.enrichment['Variant preset ID'], 'uk-pants');
  assert.match(barrel.enrichment['Prompt Description'] || '', /Everlane bottoms facts/i);
  assert.match(barrel.enrichment['Prompt Description'] || '', /Barrel-leg|FAIL_COPY/i);

  const fBtm = await computeProductEnrichment(
    'https://www.everlane.com/products/f-btm-ttb-evry-pnt-iron',
    {
      audienceGender: 'women',
      title: 'Everywhere Garment-Dyed Pant | Graphite',
    },
  );
  assert.equal(fBtm.matched.promptId, 'womens-trouser-qa90');
  assert.match(fBtm.enrichment['Prompt Description'] || '', /Garment-dyed|garment-dyed/i);
  assert.match(fBtm.enrichment['Prompt Description'] || '', /soft, washed feel/i);

  const fBtmLegacy = await computeProductEnrichment(
    'https://www.everlane.com/products/f-btm-ttb-evry-pnt-iron',
    {
      audienceGender: 'women',
      title: 'The Anywhere Pant | Iron',
    },
  );
  assert.equal(fBtmLegacy.matched.promptId, 'womens-trouser-qa90');
  assert.equal(fBtmLegacy.enrichment['Variant preset ID'], 'uk-pants');
  const fHint = resolveEverlaneSlugHints(
    fBtmLegacy.enrichment['Product URL'],
    'women',
    'The Anywhere Pant | Iron',
  );
  assert.ok(fHint?.slugTokens?.includes('pnt'), JSON.stringify(fHint?.slugTokens));
  assert.match(fHint?.reason || '', /pnt/i);

  console.log('everlane bottoms QA tests passed');
})();