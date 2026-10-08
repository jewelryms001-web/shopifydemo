#!/usr/bin/env node
// Locks the cloth rule used by Build mannequin view jobs.
// Fine two-color stripes must be named. Solid shirts must not be told to keep a print.
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(
  path.join(__dirname, 'n8n-build-mannequin-view-jobs.js'),
  'utf8',
);
const start = src.indexOf('function visionCloth');
const end = src.indexOf('const seenVision');
if (start < 0 || end < 0) {
  console.error('surfaceSpec block not found');
  process.exit(1);
}
const api = new Function(
  `${src.slice(start, end)}\nreturn { surfaceSpec, visionCloth, preferCloth };`,
)();
const { surfaceSpec, visionCloth, preferCloth } = api;

function assert(cond, msg) {
  if (!cond) {
    console.error('FAIL:', msg);
    process.exit(1);
  }
}

const stripe = surfaceSpec(
  'Linen Short-Sleeve Button-Down Shirt in Light Blue Stripes',
  'White / Blue',
  'clothing',
);
assert(stripe.kind === 'stripe', `expected stripe, got ${stripe.kind}`);
assert(/same direction/.test(stripe.surfaceRule), 'stripe rule must copy direction from the photo');
assert(!/\bvertical\b/i.test(stripe.surfaceRule), 'stripe rule must not force vertical');
assert(/White and Blue/.test(stripe.surfaceRule), 'both named colors must be in the rule');
assert(/plain White shirt/.test(stripe.surfaceRule), 'plain first color is a failed edit');
assert(/plain Blue shirt/.test(stripe.surfaceRule), 'plain second color is a failed edit');
assert(/body, sleeves, collar, and pocket/.test(stripe.surfaceRule), 'stripes cover the garment');
assert(!/\bprint\b/i.test(stripe.surfaceRule), 'stripe rule must not say print');
assert(/failed edit/.test(stripe.frontSurface) && /failed edit/.test(stripe.sideSurface), 'front and side repeat the failure');

const unnamed = surfaceSpec('The Oversized Oxford Shirt in Navy', 'Navy', 'clothing');
assert(unnamed.kind === 'photo', `a title with no pattern word must copy the photo, got ${unnamed.kind}`);
assert(!/SOLID color/.test(unnamed.surfaceRule), 'missing vision must not declare the cloth solid');
assert(!/Navy/.test(unnamed.surfaceRule), 'a color name must not be a dye instruction');
const solid = surfaceSpec('The Oversized Oxford Shirt in Navy', 'Navy', 'clothing', 'solid');
assert(solid.kind === 'solid', `expected solid, got ${solid.kind}`);
assert(/SOLID color/.test(solid.surfaceRule), 'solid rule missing');
assert(!/STRIPED cloth/.test(solid.surfaceRule), 'solid must not use the stripe rule');
assert(!/PATTERNED cloth/.test(solid.surfaceRule), 'solid must not use the print rule');

const check = surfaceSpec('Bone Plaid Shirt', 'Bone', 'clothing');
assert(check.kind === 'check', `expected check, got ${check.kind}`);
assert(/same grid/.test(check.surfaceRule), 'check rule must keep the grid');
assert(!/STRIPED cloth/.test(check.surfaceRule), 'check must not use the stripe rule');

const pin = surfaceSpec('Pinstripe Trouser', 'Charcoal', 'clothing');
assert(pin.kind === 'stripe', `pinstripe should be stripe, got ${pin.kind}`);

const linenTitle = surfaceSpec('The Classic Short-Sleeve Shirt in Linen', 'White / Blue', 'clothing');
assert(linenTitle.kind === 'photo', 'competitor linen title has no stripe word, so it must copy the photo');
const linenVision = visionCloth(
  '{"surface":"stripe","surface_note":"Thin light blue and white vertical lines, close together, on the body, sleeves, collar, and pocket.","color":"light blue and white"}',
);
assert(linenVision.kind === 'stripe', 'vision must name the linen shirt as stripe');
assert(
  preferCloth(linenTitle.kind, linenVision.kind) === 'stripe',
  'vision stripe must override a competitor title that never says stripe',
);
const linen = surfaceSpec(
  'The Classic Short-Sleeve Shirt in Linen',
  'White / Blue',
  'clothing',
  'stripe',
  linenVision.note,
);
assert(/White and Blue/.test(linen.surfaceRule), 'forced stripe still names both sheet colors');
assert(/Thin light blue and white/.test(linen.surfaceRule), 'vision cloth note is in the stripe rule');

const poplinTitle = surfaceSpec('Washed Poplin Shirt', 'Skywriting/multi', 'clothing');
assert(poplinTitle.kind === 'photo', 'Skywriting/multi is not a pattern word');
assert(!/Skywriting/.test(poplinTitle.surfaceRule), 'Skywriting must not be painted as the cloth');
const skywritingTitle = surfaceSpec(
  'Organic Cotton Washed Poplin Shirt in Skywriting Pattern',
  'Skywriting/multi',
  'clothing',
);
assert(skywritingTitle.kind === 'photo', 'the word pattern must not select a print');
assert(preferCloth(skywritingTitle.kind, 'check') === 'check', 'vision check beats a Skywriting Pattern title');
const poplinVision = visionCloth(
  '{"surface":"check","surface_note":"Gray and olive windowpane grid on a light ground."}',
);
assert(preferCloth(poplinTitle.kind, poplinVision.kind) === 'check', 'vision check overrides Skywriting solid');
const poplin = surfaceSpec('Washed Poplin Shirt', 'Skywriting/multi', 'clothing', 'check', poplinVision.note);
assert(poplin.kind === 'check', `expected check, got ${poplin.kind}`);
assert(/Do not dye the shirt one flat color/.test(poplin.surfaceRule), 'a one-word color must not dye a check');
assert(!/plain Skywriting/.test(poplin.surfaceRule), 'Skywriting must not become the only color');

const oxfordVision = visionCloth('{"surface":"solid","surface_note":"One navy color. The weave is not a stripe."}');
assert(oxfordVision.kind === 'solid', 'navy oxford vision stays solid');
assert(preferCloth('solid', oxfordVision.kind) === 'solid', 'solid title plus solid vision stays solid');
assert(preferCloth('stripe', 'solid') === 'stripe', 'a title that says stripe is kept when vision says solid');
assert(preferCloth('photo', '') === 'photo', 'no vision and no pattern word stays on the photo');

console.log('ok: stripe, solid, check, pinstripe, vision override');
