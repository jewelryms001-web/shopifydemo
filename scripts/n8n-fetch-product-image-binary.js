// Injected into n8n "Download ImgBB for Shopify" code node (replaces HTTP GET).
const row = $input.first()?.json || {};
const resolve = $('Resolve product image').first().json || {};
const imageSrc = String(
  row.image_url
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
        throw new Error(`ImgBB returned HTML (rate limit or hotlink block), status ${res.statusCode}`);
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
  throw new Error(`ImgBB download failed after ${attempts} tries: ${lastErr}. URL: ${url}`);
}

let buffer = await bufferFromCache.call(this);
let source = 'cache';

if (!buffer) {
  buffer = await bufferFromSameRunPhotoroom.call(this);
  source = buffer ? 'photoroom_binary' : source;
}

if (!buffer) {
  if (!imageSrc) throw new Error('No image URL from Resolve product image');
  buffer = await downloadWithRetries.call(this, imageSrc);
  source = 'imgbb_http';
}

const ext = detectImageExt(buffer) || 'jpg';
const binary = await this.helpers.prepareBinaryData(buffer, `product.${ext}`);

return [{
  json: {
    image_src: imageSrc,
    image_bytes: buffer.length,
    image_fetch_source: source,
  },
  binary: { data: binary },
}];
