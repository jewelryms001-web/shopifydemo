// Injected into n8n Resolve product image node
function tryNodeJson(nodeName) {
  try {
    return $(nodeName).first()?.json ?? null;
  } catch {
    return null;
  }
}

let payload = null;
let reused = false;

// Portal AI path: Pack portal AI views → this node (Cloudinary/ImgBB URL already on json.data)
const inbound = $input.first()?.json;
if (inbound?.portal_ai_views || inbound?.data?.url || inbound?.data?.image?.url) {
  payload = inbound;
  reused = Boolean(inbound.reused_photoroom);
}

if (!payload) {
  try {
    const packed = $('Pack gateway mannequin views').first().json;
    if (packed?.data?.url && packed?.gateway_mannequin_views) {
      payload = packed;
      reused = true;
    }
  } catch {}
}

if (!payload) {
  try {
    const packed = $('Pack portal AI views').first().json;
    if (packed?.data?.url) {
      payload = packed;
      reused = true;
    }
  } catch {}
}

if (!payload) {
  const uploaded = tryNodeJson('Upload to Cloudinary') || tryNodeJson('Upload to ImgBB');
  if (uploaded?.data) {
    payload = uploaded;
    reused = Boolean(uploaded.reused_photoroom);
  }
}

if (!payload) {
  const cached = tryNodeJson('Reuse ImgBB image');
  if (cached?.data) {
    payload = cached;
    reused = true;
  }
}

if (!payload) {
  const front = String(inbound?.frontUrl || '').trim();
  if (front) {
    payload = {
      reused_photoroom: true,
      portal_ai_views: true,
      data: { image: { url: front }, url: front, display_url: front },
    };
    reused = true;
  }
}

const data = payload?.data || {};
const url = data.image?.url || data.url || data.display_url || '';
if (!url) {
  throw new Error(
    'Resolve product image: missing image URL (portal AI, ImgBB upload, or reuse path)',
  );
}

const skipPhotoroomCache = Boolean(
  payload?.gateway_mannequin_views
  || payload?.portal_ai_views
  || (Array.isArray(payload?.product_image_urls) && payload.product_image_urls.length > 1),
);

let shopify_image_cache_base64 = '';
if (!skipPhotoroomCache) {
  try {
    const restored = $('Restore image binary').first();
    if (restored?.binary?.data) {
      const buf = await this.helpers.getBinaryDataBuffer(0, 'data', [restored]);
      if (buf?.length && buf.length < 12 * 1024 * 1024) {
        shopify_image_cache_base64 = buf.toString('base64');
      }
    }
  } catch {
    /* single-image path — Shopify step may HTTP download from image_upload_url */
  }
}

const frontUrl = String(payload.frontUrl || url).trim();
const sideUrl = String(payload.sideUrl || '').trim();
const backUrl = String(payload.backUrl || sideUrl || '').trim();
const materialUrl = String(payload.materialUrl || '').trim();
const product_image_urls = [];
function push(role, u) {
  const s = String(u || '').trim();
  if (!s || product_image_urls.some((x) => x.url === s)) return;
  product_image_urls.push({ role, url: s });
}
if (Array.isArray(payload.product_image_urls) && payload.product_image_urls.length) {
  for (const entry of payload.product_image_urls) {
    if (entry?.url) push(entry.role || 'view', entry.url);
  }
} else {
  push('front', frontUrl);
  push('side', sideUrl);
  push('back', backUrl);
  push('material', materialUrl);
}

return [{
  json: {
    ...payload,
    frontUrl,
    backUrl,
    materialUrl,
    product_image_urls,
    reused_photoroom: reused,
    image_upload_url: url,
    shopify_image_cache_base64,
  },
}];
