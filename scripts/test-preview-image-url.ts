#!/usr/bin/env npx tsx
import assert from 'node:assert/strict';
import {
  cloudinaryWithTransform,
  previewCardImageUrl,
  previewLightboxImageUrl,
} from '../apps/portal/lib/preview-image-url';

const sample =
  'https://res.cloudinary.com/demo/image/upload/v1234567890/sample.jpg';
const t = previewCardImageUrl(sample);
assert.match(t, /upload\/c_limit,w_420/);
assert.match(t, /sample\.jpg$/);

const twice = previewLightboxImageUrl(t);
assert.equal((t.match(/c_limit/g) || []).length, 1, 'do not double-transform');

const plain = 'https://i.ibb.co/abc/photo.png';
assert.equal(previewCardImageUrl(plain), plain);

console.log('preview-image-url tests passed');