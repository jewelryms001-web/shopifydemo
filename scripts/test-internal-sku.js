#!/usr/bin/env node
const INTERNAL = require('./n8n-internal-sku.js');

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

assert(INTERNAL.isInternalSku('SHIR-A3K9P2'), 'valid internal');
assert(!INTERNAL.isInternalSku('3902-1530-655-YE-XS'), 'competitor sku rejected');
assert(!INTERNAL.isInternalSku(''), 'empty rejected');

const kept = INTERNAL.resolveInternalSku('LINN-X7Y2Z9', 'Men > Shirts');
assert(kept === 'LINN-X7Y2Z9', 'keeps internal');

const gen = INTERNAL.resolveInternalSku('3902-1530-655-YE-XS', 'Women > Dresses');
assert(INTERNAL.isInternalSku(gen), 'generates when competitor sku passed');

console.log('test-internal-sku.js: OK');
