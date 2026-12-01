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
  assert.match(poplin.enrichment['Prompt Description'] || '', /FORBIDDEN chambray/i);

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

  const linenBlue = await computeProductEnrichment(
    'https://www.everlane.com/products/mens-linen-ss-shirt-white-blue',
    { title: 'The Classic Short-Sleeve Shirt in Linen | White / Blue' },
  );
  assert.match(
    linenBlue.enrichment['Prompt Description'] || '',
    /do NOT use "striped"/i,
    'linen white-blue must forbid vision-only stripe',
  );

  const flannelEnriched = await computeProductEnrichment(
    'https://www.everlane.com/products/m-btdn-fla-btn-ls2-cplm',
    { title: 'Brushed Flannel Shirt | Dark Chocolate' },
  );
  assert.equal(flannelEnriched.matched.promptId, 'mens-shirt-qa90');

  const storeSweaters = 'Store type: Sweaters · Everlane';
  const linenTank = await computeProductEnrichment(
    'https://www.everlane.com/products/womens-lace-trimmed-tank-in-fine-linen-bone',
    {
      audienceGender: 'women',
      title: 'Lace-Trimmed Tank in Fine Linen | Bone',
      description: storeSweaters,
    },
  );
  assert.equal(linenTank.enrichment.Collection, 'womens-tees', linenTank.enrichment.Collection);
  assert.equal(linenTank.matched.promptId, 'womens-tee-qa90', linenTank.matched.promptId);

  const caftan = await computeProductEnrichment(
    'https://www.everlane.com/products/womens-cotton-knit-caftan-top-bone',
    {
      audienceGender: 'women',
      title: 'The Cotton Knit Caftan Top | Bone',
      description: storeSweaters,
    },
  );
  assert.equal(caftan.enrichment.Collection, 'womens-tops', caftan.enrichment.Collection);
  assert.equal(caftan.matched.promptId, 'womens-top-qa90', caftan.matched.promptId);
  assert.notEqual(caftan.matched.promptId, 'womens-shirt-qa90', 'caftan must not use woven shirt QA');
  assert.ok(!/Sweater/i.test(caftan.enrichment.Type), caftan.enrichment.Type);

  const relaxedLinen = await computeProductEnrichment(
    'https://www.everlane.com/products/womens-relaxed-linen-shirt-agave-green',
    {
      audienceGender: 'women',
      title: 'The Relaxed Linen Shirt | Agave Green',
    },
  );
  assert.equal(relaxedLinen.enrichment.Collection, 'womens-shirts', relaxedLinen.enrichment.Collection);
  assert.equal(relaxedLinen.matched.promptId, 'womens-shirt-qa90', relaxedLinen.matched.promptId);
  assert.notEqual(relaxedLinen.matched.promptId, 'mens-shirt-qa90');
  assert.match(relaxedLinen.enrichment['Product category'] || '', /Linen|Shirts/i);

  const womensFlannel = await computeProductEnrichment(
    'https://www.everlane.com/products/f-btdn-fla-clr-ls-bchbk',
    {
      audienceGender: 'women',
      title: 'Flannel Shirt | Birch/Black',
      description:
        'The seasonal staple gets an upgrade with a stand collar for a more elevated take. Made from 100% certified organic cotton—double-brushed.',
    },
  );
  assert.equal(womensFlannel.matched.promptId, 'womens-shirt-qa90', womensFlannel.matched.promptId);
  assert.equal(womensFlannel.enrichment.Collection, 'womens-shirts');
  const wFlannelDesc = womensFlannel.enrichment['Prompt Description'] || '';
  assert.match(wFlannelDesc, /stand-collar flannel/i);
  assert.match(wFlannelDesc, /Chic Organic Cotton Flannel Shirt/i);
  assert.match(wFlannelDesc, /double-brushed/i);

  console.log('everlane shirt lookup tests passed');
})();