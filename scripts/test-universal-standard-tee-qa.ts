#!/usr/bin/env npx tsx
import assert from 'node:assert/strict';
import { computeProductEnrichment } from '../apps/portal/lib/lookup-enrich';

const url =
  'https://www.universalstandard.com/products/cloud-rib-long-sleeve-v-neck-tee-nordic-blue-stripe';
const title = 'Cloud Rib Long Sleeve V-Neck Tee - Nordic Blue Stripe';

(async () => {
  const pack = await computeProductEnrichment(url, {
    audienceGender: 'women',
    title,
    description:
      "A slim fit staple with the perfect down-to-there V-neck. Made from our newly sustainable fine ribbed jersey.",
  });
  assert.equal(pack.matched.promptId, 'womens-tee-qa90');
  const desc = pack.enrichment['Prompt Description'] || '';
  assert.match(desc, /cloud rib|ribbed jersey/i);
  assert.match(desc, /Nordic Blue Stripe|Long Sleeve V-Neck Tee/i);
  assert.match(desc, /Jaccard|45%|6\+ consecutive/i);
  console.log('universal standard cloud rib tee QA facts: ok');
})();