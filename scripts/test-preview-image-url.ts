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

const materialCrop =
  'https://res.cloudinary.com/demo/image/upload/c_crop,g_center,w_0.45,h_0.45/c_limit,w_1600/v1796069682/shopify-n8n-ai-views/mannequin-material.webp';
const materialPreview = previewCardImageUrl(materialCrop);
assert.match(materialPreview, /c_crop,g_center,w_0\.45,h_0\.45/);
assert.match(materialPreview, /c_limit,w_420/);
assert.match(materialPreview, /v1796069682\/shopify-n8n-ai-views/);
assert.doesNotMatch(
  materialPreview,
  /\/upload\/c_limit,w_420,h_560[^/]*\/v1796069682/,
  'preview must not drop material c_crop',
);

console.log('preview-image-url tests passed');