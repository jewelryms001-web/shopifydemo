// Injected into n8n "Download ImgBB for Shopify" code node (HTTP GET from Cloudinary/any URL).
// n8n UI: Mode MUST be "Run once for each item" (after List product images outputs 3 items).

// Per-item mode: read current row from $input.item.json ($json is also set on most n8n versions).
function inputRow() {
  const fromItem = $input.item?.json;
  if (fromItem && typeof fromItem === 'object' && !Array.isArray(fromItem)) return fromItem;
  if (typeof $json === 'object' && $json !== null && !Array.isArray($json)) return $json;
  return {};
}
const row = inputRow();
const resolve = $('Resolve product image').first().json || {};
const itemUrl = String(row.image_url || '').trim();
const imageSrc = String(
  itemUrl
  || resolve.image_upload_url
  || resolve.data?.image?.url
  || resolve.data?.url
  || resolve.data?.display_url
  || '',
).trim();

function detectImageExt(buf) {
  if (!buf?.length) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50) return 'png';
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'jpg';
  if (buf[0] === 0x47 && buf[1] === 0x49) return 'gif';
  if (buf.length > 12 && buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return 'webp';
  return null;
}

async function bufferFromCache() {
  const b64 = String(resolve.shopify_image_cache_base64 || '').trim();
  if (!b64) return null;
  return Buffer.from(b64, 'base64');
}

async function bufferFromSameRunPhotoroom() {
  try {
    const item = $('Restore image binary').first();
    if (!item?.binary?.data) return null;
    return await this.helpers.getBinaryDataBuffer(0, 'data', [item]);
  } catch {
    return null;
  }
}

async function downloadWithRetries(url) {
  const attempts = 4;
  const waitMs = 3500;
  let lastErr = '';
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await this.helpers.httpRequest({
        method: 'GET',
        url,
        encoding: 'arraybuffer',
        returnFullResponse: true,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; ShopifyProductAdd/2.0; +https://8kqexi-2j.myshopify.com)',
          Accept: 'image/jpeg,image/png,image/webp,image/gif',
          Referer: 'https://res.cloudinary.com/',
        },
        timeout: 120000,
      });
      const body = res.body;
      const buf = Buffer.isBuffer(body) ? body : Buffer.from(body);
      const ct = String(res.headers?.['content-type'] || '').toLowerCase();
      if (ct.includes('text/html') && !detectImageExt(buf)) {
        throw new Error(`Host returned HTML (block or rate limit), status ${res.statusCode}`);
      }
      if (!detectImageExt(buf)) {
        throw new Error(`Not an image (${buf.slice(0, 24).toString('hex')}), content-type ${ct}`);
      }
      return buf;
    } catch (e) {
      lastErr = e.message || String(e);
      if (i < attempts - 1) await new Promise((r) => setTimeout(r, waitMs * (i + 1)));
    }
  }
  throw new Error(`Image download failed after ${attempts} tries: ${lastErr}. URL: ${url}`);
}

const imageCount = Number(row.image_count || 0);
const multiViewPath = Boolean(
  imageCount > 1
  || resolve.gateway_mannequin_views
  || resolve.portal_ai_views
  || (Array.isArray(resolve.product_image_urls) && resolve.product_image_urls.length > 1),
);

let buffer = null;
let source = '';

if (multiViewPath) {
  if (!itemUrl) {
    throw new Error(
      `Multi-view Shopify upload requires image_url on list item #${row.image_index ?? '?'} ` +
        `(role=${row.image_role || 'unknown'}). Re-import List/Download nodes from repo.`,
    );
  }
  buffer = await downloadWithRetries.call(this, itemUrl);
  source = 'multi_view_http';
} else {
  buffer = await bufferFromCache.call(this);
  source = buffer ? 'cache' : source;
  if (!buffer) {
    buffer = await bufferFromSameRunPhotoroom.call(this);
    source = buffer ? 'photoroom_binary' : source;
  }
  if (!buffer) {
    if (!imageSrc) throw new Error('No image URL for this item');
    buffer = await downloadWithRetries.call(this, imageSrc);
    source = itemUrl ? 'hosted_http' : 'hosted_http';
  }
}

const ext = detectImageExt(buffer) || 'jpg';
const role = String(row.image_role || 'front').replace(/[^\w-]+/g, '-');
const binary = await this.helpers.prepareBinaryData(buffer, `product-${role}.${ext}`);

// Per-item mode: return ONE item object (not an array — array causes "json property isn't an object").
return {
  json: {
    product_id: row.product_id || $('Create a product').first().json.id,
    image_src: itemUrl || imageSrc,
    image_url: itemUrl || imageSrc,
    image_role: row.image_role || 'front',
    image_index: row.image_index ?? 0,
    image_count: imageCount || undefined,
    image_bytes: buffer.length,
    image_fetch_source: source,
    multi_view_path: multiViewPath,
  },
  binary: { data: binary },
};
