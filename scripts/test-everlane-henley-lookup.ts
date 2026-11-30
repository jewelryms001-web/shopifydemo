#!/usr/bin/env npx tsx
import assert from 'node:assert/strict';
import { computeProductEnrichment } from '../apps/portal/lib/lookup-enrich';

const cases: { url: string; title: string; promptId: string; collection: string }[] = [
  {
    url: 'https://www.everlane.com/products/f-t-prb-hnly-ls-blu',
    title: 'The Luxe Rib Henley | Cashmere Blue',
    promptId: 'womens-top-qa90',
    collection: 'womens-tops',
  },
  {
    url: 'https://www.everlane.com/products/f-t-prb-hnly-ls-wine',
    title: 'The Luxe Rib Henley | Deep Plum',
    promptId: 'womens-top-qa90',
    collection: 'womens-tops',
  },
  {
    url: 'https://www.everlane.com/products/f-t-crb-rag-hen-pine',
    title: 'Effortless Rib Raglan Henley | Ponderosa Pine',
    promptId: 'womens-top-qa90',
    collection: 'womens-tops',
  },
  {
    url: 'https://www.everlane.com/products/f-t-crb-rag-hen-grstn',
    title: 'Effortless Rib Raglan Henley | Graystone',
    promptId: 'womens-top-qa90',
    collection: 'womens-tops',
  },
  {
    url: 'https://www.everlane.com/products/womens-renew-long-liner-black',
    title: 'The ReNew Long Liner | Black',
    promptId: 'womens-outerwear-qa90',
    collection: 'womens-outerwear',
  },
  {
    url: 'https://www.everlane.com/products/f-swtr-apc-cdgn-rag-amb',
    title: 'Ribbed Cropped Cardigan in Alpaca | Heathered Amber',
    promptId: 'womens-sweater-qa90',
    collection: 'womens-sweaters',
  },
];

(async () => {
  for (const c of cases) {
    const pack = await computeProductEnrichment(c.url, { title: c.title });
    assert.equal(pack.matched.promptId, c.promptId, `${c.url} promptId`);
    assert.equal(pack.enrichment.Collection, c.collection, `${c.url} collection`);
    const desc = pack.enrichment['Prompt Description'] || '';
    if (c.promptId === 'womens-top-qa90') {
      assert.match(desc, /henley/i, `${c.url} henley facts`);
      assert.match(desc, /crew neck tee/i, `${c.url} forbid crew tee`);
    }
    if (c.url.includes('long-liner')) {
      assert.match(desc, /liner|NOT a t-shirt/i, `${c.url} liner facts`);
    }
    if (c.url.includes('cdgn')) {
      assert.match(desc, /cardigan/i, `${c.url} cardigan facts`);
      assert.match(desc, /alpaca/i, `${c.url} alpaca facts`);
    }
    if (c.url.includes('prb-hnly')) {
      assert.match(desc, /Luxe Rib Henley in/i, `${c.url} luxe rib title clone guard`);
    }
    if (c.url.includes('crb-rag-hen')) {
      assert.match(desc, /FAIL_COPY|6\+ consecutive/i, `${c.url} henley copy guard`);
      assert.match(desc, /sentence order|mirror/i, `${c.url} henley paraphrase`);
      assert.match(desc, /three-quarter raglan sleeves and a six-button placket/i, `${c.url} forbidden raglan clause`);
      assert.match(desc, /FORBIDDEN title word .blouse/i, `${c.url} henley blouse ban`);
      assert.match(desc, /QA accuracy checklist/i, `${c.url} henley accuracy checklist`);
    }
  }
  console.log('everlane henley / liner / cardigan lookup tests passed');
})();