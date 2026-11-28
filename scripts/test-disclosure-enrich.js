#!/usr/bin/env node
const ORG = require('./n8n-shopify-organization.js');

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const truckerRow = {
  'Product URL': 'https://www.fashionnova.com/products/mens-denim-trucker-jacket-light-blue',
  'Product category': 'Men > Outerwear > Jacket',
  'Variant profile': 'clothing_alpha',
  Disclosures: '',
};
const truckerText = ORG.resolveDisclosures(truckerRow, { title: 'Denim Trucker Jacket' });
assert(truckerText.includes('trucker') || truckerText.includes('denim'), 'trucker disclosure text');

const explicit = {
  Disclosures: 'Custom care line from sheet.',
  'Product category': 'Men > Shirts',
};
assert(ORG.resolveDisclosures(explicit, {}) === 'Custom care line from sheet.', 'sheet Disclosures wins');

const shirtRow = {
  'Product URL': 'https://shop.mango.com/men/shirts/linen-shirt',
  'Product category': 'Men > Shirts > Linen',
  'Variant profile': 'clothing_alpha',
};
const shirtText = ORG.resolveDisclosures(shirtRow, {});
assert(shirtText.includes('30°C') || shirtText.includes('wash'), 'shirt keyword disclosure');

const baggyJeansUrl =
  'https://www.fashionnova.com/products/after-hours-low-rise-baggy-jeans?color=black-wash';
const baggyRow = {
  'Product URL': baggyJeansUrl,
  'Product category': 'Women > Jeans > Straight',
  'Variant profile': 'clothing_numeric',
};
const baggyHit = ORG.resolveDisclosureFromLibrary(
  baggyJeansUrl + ' Women > Jeans > Straight',
  'clothing_numeric',
  baggyRow,
);
assert(baggyHit.presetId === 'uk-jeans', `baggy jeans → uk-jeans (got ${baggyHit.presetId})`);
assert(!ORG.disclosureKeywordMatches('baggy-jeans', 'bag'), 'bag must not match inside baggy');

const blazerRow = {
  'Product URL': 'https://www.everlane.com/products/womens-oversized-blazer-stretch-linen-birch',
  'Product category': 'Women > Outerwear > Blazer',
  Collection: 'womens-outerwear',
  'Variant preset ID': 'uk-outerwear',
  'Variant profile': 'clothing_alpha',
};
const blazerHit = ORG.resolveDisclosureFromLibrary(
  blazerRow['Product URL'] + ' ' + blazerRow['Product category'],
  'clothing_alpha',
  blazerRow,
);
assert(
  blazerHit.presetId === 'uk-outerwear',
  `blazer disclosure preset aligns with collection (got ${blazerHit.presetId})`,
);

console.log('All disclosure enrich tests passed');
