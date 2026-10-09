#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, 'n8n-decide-side-retry.js'), 'utf8');
const start = src.indexOf('function sideAngle');
const end = src.indexOf('const raw = visionText');
if (start < 0 || end < 0) {
  console.error('sideAngle not found');
  process.exit(1);
}
const sideAngle = new Function(`${src.slice(start, end)}\nreturn sideAngle;`)();

function assert(cond, msg) {
  if (!cond) {
    console.error('FAIL:', msg);
    process.exit(1);
  }
}

assert(sideAngle('{"angle":"side"}') === 'side', 'json side');
assert(sideAngle('{"angle":"front"}') === 'front', 'json front');
assert(sideAngle('the chest faces the camera') === 'front', 'unknown text is not accepted as a side');
assert(sideAngle('strict side profile') === 'side', 'side word without front');

const build = fs.readFileSync(path.join(__dirname, 'n8n-build-mannequin-view-jobs.js'), 'utf8');
assert(build.includes('Exactly one sleeve is visible.'), 'side prompt requires one sleeve');
assert(build.includes('use_source_photo: true'), 'material still uses the competitor photo');
assert(build.includes('side_retry_prompt'), 'side retry prompt is on the side job');

console.log('ok: side angle');
