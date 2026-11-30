#!/usr/bin/env npx tsx
import assert from 'node:assert/strict';
import { coalesceFirstProductUrl, normalizeProductUrl } from '../apps/portal/lib/normalize-product-url';

const glued =
  'https://www.everlane.com/products/f-btm-ttb-evry-pnt-ironhttps://www.everlane.com/products/womens-utility-arc-pant-dark-moss-ctn';
const first = coalesceFirstProductUrl(glued);
assert.equal(first, 'https://www.everlane.com/products/f-btm-ttb-evry-pnt-iron');
assert.equal(
  normalizeProductUrl(glued),
  'https://www.everlane.com/products/f-btm-ttb-evry-pnt-iron',
);

console.log('normalize-product-url tests passed');