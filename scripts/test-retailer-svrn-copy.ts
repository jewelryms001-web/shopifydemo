#!/usr/bin/env npx tsx
import assert from 'node:assert/strict';
import { computeProductEnrichment } from '../apps/portal/lib/lookup-enrich';

(async () => {
  const pack = await computeProductEnrichment(
    'https://www.svrn.com/collections/new-arrivals-men/products/homme-plisse-issey-miyake-slant-cargo-blouson-in-shadow-navy-fw26-svrn',
    {
      title: 'Slant Cargo Blouson in Shadow Navy',
      description:
        'This jacket is crafted from medium weight pleated polyester featuring a classic collar, button front closure, slant patch pockets at the front and buttoned cuffs.',
      audienceGender: 'men',
    },
  );

  assert.equal(pack.matched.promptId, 'mens-outerwear-qa90');
  assert.equal(pack.enrichment.Collection, 'mens-outerwear');
  const desc = pack.enrichment['Prompt Description'] || '';
  assert.match(desc, /SVRN pleated|Retailer copy facts/i);
  assert.match(desc, /slant patch pockets/i);
  assert.match(desc, /Homme Plissé|Issey Miyake/i);
  assert.match(desc, /NOT stripes|FORBIDDEN "stripe"/i);
  assert.match(desc, /Shadow Navy|deep navy/i);

  console.log('retailer SVRN copy tests passed');
})();