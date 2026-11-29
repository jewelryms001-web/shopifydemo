#!/usr/bin/env npx tsx
import assert from 'node:assert/strict';
import { resolveEverlaneSlugHints } from '../apps/portal/lib/everlane-slug-hints';
import { computeProductEnrichment } from '../apps/portal/lib/lookup-enrich';

const urls = {
  thermal: 'https://www.everlane.com/products/mens-thermal-cozy-waffle-crew-bone',
  corduroy: 'https://www.everlane.com/products/m-btdn-fic-shrt-ls-choc',
  poplin:
    'https://www.everlane.com/products/mens-washed-poplin-shirt2-mazarine-blue-optic-white',
};

(async () => {
  const thermal = await computeProductEnrichment(urls.thermal, {
    title: 'Thermal Crew in Cozy Waffle | Bone',
    description: 'Knit top',
  });
  assert.equal(thermal.matched.promptId, 'mens-sweater-qa90', thermal.matched.promptId);
  assert.match(thermal.enrichment.Type, /Sweatshirt/i);

  const cord = await computeProductEnrichment(urls.corduroy, {
    title: 'Pinwale Corduroy Shirt | Deep Taupe',
  });
  assert.equal(cord.matched.promptId, 'mens-shirt-qa90', cord.matched.promptId);
  assert.ok(!/Linen/i.test(cord.enrichment.Type), cord.enrichment.Type);
  assert.notEqual(cord.matched.promptId, 'mango-linen-qa90');

  const poplin = await computeProductEnrichment(urls.poplin, {
    title: 'Washed Poplin Shirt | Mazarine Blue / Optic White',
  });
  assert.equal(poplin.matched.promptId, 'mens-shirt-qa90', poplin.matched.promptId);
  assert.ok(!/Linen/i.test(poplin.enrichment.Type), poplin.enrichment.Type);

  const mango = await computeProductEnrichment(
    'https://shop.mango.com/us/en/p/men/shirts/linen/regular-fit-100-linen-shirt/37031400/51/00',
    { title: 'Regular-fit 100% linen shirt' },
  );
  assert.equal(mango.matched.promptId, 'mango-linen-qa90');

  const linenHint = resolveEverlaneSlugHints(
    'https://www.everlane.com/products/mens-linen-ss-shirt-white',
    'men',
    'The Classic Short-Sleeve Shirt in Linen | White',
  );
  assert.ok(linenHint?.copyFacts?.length, 'linen SS should attach copyFacts');
  assert.match(linenHint!.copyFacts!.join(' '), /FORBIDDEN.*Classic/i);

  const flannelHint = resolveEverlaneSlugHints(
    'https://www.everlane.com/products/m-btdn-fla-btn-ls2-cplm',
    'men',
    'Brushed Flannel Shirt',
  );
  assert.ok(flannelHint?.copyFacts?.length, 'flannel should attach copyFacts');
  assert.match(flannelHint!.copyFacts!.join(' '), /brushed.*flannel/i);

  const linenEnriched = await computeProductEnrichment(
    'https://www.everlane.com/products/mens-linen-ss-shirt-white',
    { title: 'The Classic Short-Sleeve Shirt in Linen | White' },
  );
  assert.equal(linenEnriched.matched.promptId, 'mens-shirt-qa90');

  const flannelEnriched = await computeProductEnrichment(
    'https://www.everlane.com/products/m-btdn-fla-btn-ls2-cplm',
    { title: 'Brushed Flannel Shirt | Dark Chocolate' },
  );
  assert.equal(flannelEnriched.matched.promptId, 'mens-shirt-qa90');

  console.log('everlane shirt lookup tests passed');
})();