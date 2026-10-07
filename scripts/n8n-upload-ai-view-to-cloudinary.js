// n8n Code node: "Upload AI view to Cloudinary" (replaces Upload AI view to ImgBB)
// Mode: Run once for each item — after Stamp view binary name.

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

function cloudinaryConfig() {
  const fromUrl = parseCloudinaryUrl($env.CLOUDINARY_URL || $vars.CLOUDINARY_URL || '');
  const cloudName = unwrap(
    $env.CLOUDINARY_CLOUD_NAME || $vars.CLOUDINARY_CLOUD_NAME || fromUrl?.cloudName || '',
  );
  const apiKey = unwrap($env.CLOUDINARY_API_KEY || $vars.CLOUDINARY_API_KEY || fromUrl?.apiKey || '');
  const apiSecret = unwrap(
    $env.CLOUDINARY_API_SECRET || $vars.CLOUDINARY_API_SECRET || fromUrl?.apiSecret || '',
  );
  const folder = String($env.CLOUDINARY_FOLDER || $vars.CLOUDINARY_FOLDER || 'shopify-n8n-ai-views').trim();
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error(
      'Cloudinary not configured — set n8n variable CLOUDINARY_URL ' +
        '(cloudinary://API_KEY:API_SECRET@CLOUD_NAME) or CLOUDINARY_CLOUD_NAME + API_KEY + API_SECRET',
    );
  }
  return { cloudName, apiKey, apiSecret, folder };
}

function detectMime(buf) {
  if (!buf?.length) return 'image/png';
  if (buf[0] === 0x89 && buf[1] === 0x50) return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
  return 'image/png';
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
  const publicIdBase = String(nameHint || 'mannequin-view')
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
  return { url, public_id: res.public_id || signPayload.public_id };
}

const item = $input.item;
const meta = { ...(item.json || {}) };
const role = String(meta.view_role || 'view').toLowerCase();
const key = String(meta.generation_key || `${role}-${$itemIndex ?? 0}`).slice(0, 60);

if (!item.binary || !Object.keys(item.binary).length) {
  throw new Error(`Upload AI view to Cloudinary (${role}): missing binary from Stamp`);
}

const binKey = item.binary.data ? 'data' : Object.keys(item.binary)[0];
const buffer = await this.helpers.getBinaryDataBuffer(0, binKey, [item]);
const { url, public_id } = await uploadBuffer.call(this, buffer, `mannequin-${role}-${key}`);

return {
  json: {
    ...meta,
    cloudinary_upload: true,
    secure_url: url,
    public_id,
    view_role: role,
    data: {
      image: { url },
      url,
      display_url: url,
    },
  },
};
