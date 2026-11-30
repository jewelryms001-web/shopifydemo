#!/usr/bin/env npx tsx
import assert from 'node:assert/strict';
import { computeProductEnrichment } from '../apps/portal/lib/lookup-enrich';

const chinoUrl = 'https://www.everlane.com/products/mens-performance-chino-2-slate-grey';
const chinoTitle = 'The Performance Chino 2.0 | Slate Grey';
const chinoDesc =
  "Because you always need a chino. New slim fit with more room in the leg, cut from bistretch cotton twill. Wear them with a blazer for work or a tee for everything else. They're chinos—reliable, uncomplicated, and exactly what you need when jeans feel too casual and trousers feel too dressy. Bottoms";

(async () => {
  const withPeek = await computeProductEnrichment(chinoUrl, {
    audienceGender: 'men',
    title: chinoTitle,
    description: chinoDesc,
  });
  assert.equal(withPeek.enrichment['Product category'], 'Men > Pants > Casual');
  assert.equal(withPeek.matched.promptId, 'mens-pants-qa90');
  assert.equal(withPeek.enrichment['Variant preset ID'], 'uk-pants');
  assert.equal(withPeek.enrichment['Disclosure preset ID'], 'uk-pants');
  assert.match(
    withPeek.matched.shopifyCategoryPath || '',
    /Pants/i,
    'styling copy “tee” must not yield T-Shirts taxonomy',
  );
  assert.doesNotMatch(withPeek.matched.shopifyCategoryPath || '', /T-Shirts/i);
  assert.notEqual(withPeek.matched.productTypeRule?.keyword, 'tee');

  const titleOnly = await computeProductEnrichment(chinoUrl, {
    audienceGender: 'men',
    title: chinoTitle,
  });
  assert.match(titleOnly.matched.shopifyCategoryPath || '', /Pants/i);

  console.log('everlane chino taxonomy tests passed');
})();