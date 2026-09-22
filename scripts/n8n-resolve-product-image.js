// Injected into n8n Resolve product image node
let payload = null;
let reused = false;

try {
  const uploaded = $('Upload to ImgBB').first().json;
  if (uploaded?.data) {
    payload = uploaded;
    reused = Boolean(uploaded.reused_photoroom);
  }
} catch {
  /* fresh Photoroom path did not run */
}

if (!payload) {
  const cached = $('Reuse ImgBB image').first().json;
  payload = cached;
  reused = true;
}

const data = payload.data || {};
const url = data.image?.url || data.url || data.display_url || '';
if (!url) {
  throw new Error('Resolve product image: missing image URL after upload/reuse');
}

let shopify_image_cache_base64 = '';
try {
  const restored = $('Restore image binary').first();
  if (restored?.binary?.data) {
    const buf = await this.helpers.getBinaryDataBuffer(0, 'data', [restored]);
    if (buf?.length && buf.length < 12 * 1024 * 1024) {
      shopify_image_cache_base64 = buf.toString('base64');
    }
  }
} catch {
  /* reuse-only path — Shopify step will HTTP download with retries */
}

return [{
  json: {
    ...payload,
    reused_photoroom: reused,
    image_upload_url: url,
    shopify_image_cache_base64,
  },
}];
