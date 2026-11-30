#!/usr/bin/env npx tsx
import assert from 'node:assert/strict';
import { computeProductEnrichment } from '../apps/portal/lib/lookup-enrich';

const url = 'https://www.universalstandard.com/products/shoulder-knot-dress-black';

(async () => {
  const pack = await computeProductEnrichment(url, {
    title: 'Shoulder Knot Dress - Black',
    audienceGender: 'women',
  });
  assert.equal(pack.matched.promptId, 'womens-dress-qa90');
  const desc = pack.enrichment['Prompt Description'] || '';
  assert.match(desc, /Elegant Knot Shoulder Dress|Knot \+ Shoulder \+ Dress/i, 'shoulder knot title FAIL_COPY guard');
  assert.match(desc, /asymmetric shoulder straps|Resort isn/i, 'forbid resort/body echo chains');
  const cardi = await computeProductEnrichment(
    'https://www.universalstandard.com/products/monterey-brushed-wool-blend-wrap-cardigan-black',
    {
      title: 'Monterey Brushed Wool Blend Wrap Cardigan - Black',
      audienceGender: 'women',
    },
  );
  assert.equal(cardi.matched.promptId, 'womens-sweater-qa90');
  const cardiDesc = cardi.enrichment['Prompt Description'] || '';
  assert.match(cardiDesc, /Brushed Wool Blend Wrap Cardigan|4\+ consecutive/i, 'monterey title FAIL_COPY guard');
  assert.match(cardiDesc, /Plus Size|Elevated essentials/i, 'forbid US boilerplate');

  console.log('universal standard dress copy tests passed');
})();