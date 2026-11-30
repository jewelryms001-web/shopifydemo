#!/usr/bin/env npx tsx
import assert from 'node:assert/strict';
import { stripWearWithStylingCopy } from '../apps/portal/lib/lookup-enrich';
import { computeProductEnrichment } from '../apps/portal/lib/lookup-enrich';

const stripped = stripWearWithStylingCopy(
  'Wear them with a blazer for work or a tee for everything else.',
);
assert.doesNotMatch(stripped, /\btee\b/);
assert.doesNotMatch(stripped, /\bblazer\b/);

(async () => {
  const chinoUrl = 'https://www.everlane.com/products/mens-performance-chino-2-slate-grey';
  const pack = await computeProductEnrichment(chinoUrl, {
    audienceGender: 'men',
    title: 'The Performance Chino 2.0 | Slate Grey',
    description:
      'Wear them with a blazer for work or a tee for everything else. They are chinos.',
  });
  assert.notEqual(pack.matched.productTypeRule?.keyword, 'tee');
  assert.notEqual(pack.matched.productTypeRule?.keyword, 'blazer');

  console.log('wear-with styling copy tests passed');
})();