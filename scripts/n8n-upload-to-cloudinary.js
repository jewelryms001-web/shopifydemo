// n8n Code node: "Upload to Cloudinary" (replaces Upload to ImgBB — Photoroom path)
// Mode: Run once for all items — input carries binary from Restore image binary.

const crypto = require('crypto');

function unwrap(v) {
  let s = String(v || '').trim();
  if (s.startsWith('<') && s.endsWith('>') && s.length > 2) s = s.slice(1, -1).trim();
  return s;
}

function parseCloudinaryUrl(raw) {
  const m = /^cloudinary:\/\/([^:]+):([^@]+)@([^/?]+)/i.exec(String(raw || '').trim());
  if (!m) return null;
  return { apiKey: unwrap(m[1]), apiSecret: unwrap(m[2]), cloudName: unwrap(m[3]) };
}

function n8nVar(name) {
  try {
    const v = $vars[name];
    if (v !== undefined && v !== null && String(v).trim()) return String(v).trim();
  } catch {
    /* n8n Cloud blocks $env in Code nodes — use Settings → Variables only */
  }
  return '';
}

function cloudinaryConfig() {
  const fromUrl = parseCloudinaryUrl(n8nVar('CLOUDINARY_URL'));
  const cloudName = unwrap(n8nVar('CLOUDINARY_CLOUD_NAME') || fromUrl?.cloudName || '');
  const apiKey = unwrap(n8nVar('CLOUDINARY_API_KEY') || fromUrl?.apiKey || '');
  const apiSecret = unwrap(n8nVar('CLOUDINARY_API_SECRET') || fromUrl?.apiSecret || '');
  const folder = n8nVar('CLOUDINARY_FOLDER') || 'shopify-n8n';
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error(
      'Cloudinary not configured — n8n Settings → Variables: CLOUDINARY_URL ' +
        '(cloudinary://API_KEY:API_SECRET@CLOUD_NAME) or CLOUDINARY_CLOUD_NAME + API_KEY + API_SECRET. ' +
        'Do not use $env in Code nodes on n8n Cloud.',
    );
  }
  return { cloudName, apiKey, apiSecret, folder };
}

function detectMime(buf) {
  if (!buf?.length) return 'image/jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50) return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
  if (buf[0] === 0x47 && buf[1] === 0x49) return 'image/gif';
  if (buf.length > 12 && buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') {
    return 'image/webp';
  }
  return 'image/jpeg';
}

function signParams(params, apiSecret) {
  const sorted = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return crypto.createHash('sha1').update(sorted + apiSecret).digest('hex');
}

async function uploadBuffer(buffer, nameHint) {
  const cfg = cloudinaryConfig();
  const mime = detectMime(buffer);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const publicIdBase = String(nameHint || 'photoroom-front')
    .replace(/[^\w.-]+/g, '_')
    .slice(0, 72);
  const signPayload = {
    folder: cfg.folder,
    public_id: `${publicIdBase}-${timestamp}`,
    timestamp,
  };
  const signature = signParams(signPayload, cfg.apiSecret);
  const body = {
    file: `data:${mime};base64,${buffer.toString('base64')}`,
    api_key: cfg.apiKey,
    timestamp,
    signature,
    folder: cfg.folder,
    public_id: signPayload.public_id,
  };
  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/image/upload`;
  const res = await this.helpers.httpRequest({
    method: 'POST',
    url: endpoint,
    body,
    json: true,
    timeout: 120000,
  });
  const url = String(res.secure_url || res.url || '').trim();
  if (!url) {
    throw new Error(`Cloudinary upload failed: ${JSON.stringify(res).slice(0, 400)}`);
  }
  return { url, public_id: res.public_id || signPayload.public_id, cloudinary: res };
}

const inputItem = $input.first();
let payload = inputItem.json;
if (payload == null) payload = {};
else if (typeof payload === 'string') {
  try {
    payload = JSON.parse(payload);
  } catch {
    payload = { text: payload };
  }
}

const binItem = inputItem.binary?.data ? inputItem : $('Restore image binary').first();
if (!binItem?.binary?.data) {
  throw new Error('No image binary — cannot upload to Cloudinary (check Restore image binary / Photoroom)');
}

const buffer = await this.helpers.getBinaryDataBuffer(0, 'data', [binItem]);
const sku = String($('Active product row').first()?.json?.SKU || 'product').trim();
const { url, public_id, cloudinary } = await uploadBuffer.call(this, buffer, `photoroom-${sku}`);

return [{
  json: {
    ...payload,
    cloudinary_upload: true,
    secure_url: url,
    public_id,
    data: {
      image: { url },
      url,
      display_url: url,
    },
  },
}];
