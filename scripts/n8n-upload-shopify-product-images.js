// n8n Code node: "Upload image to Shopify" (replaces HTTP Request for multi-image)
// Mode: Run once for all items — uploads sequentially with delay + 409 retry.
// Attach credential: Shopify OAuth2 → "Shopify account" on this Code node.

const SHOP_HOST = '0kaz4e-ru.myshopify.com';
const CREDENTIAL_TYPE = 'shopifyOAuth2Api';

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function is409(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  return msg.includes('409') || msg.includes('currently being modified');
}

async function shopifyPost(body, productId) {
  const options = {
    method: 'POST',
    url: `https://${SHOP_HOST}/admin/api/2026-10/products/${productId}/images.json`,
    body,
    json: true,
  };

  const helpers = this.helpers;
  if (helpers.httpRequestWithAuthentication) {
    return helpers.httpRequestWithAuthentication.call(this, CREDENTIAL_TYPE, options);
  }
  if (helpers.requestWithAuthentication) {
    return helpers.requestWithAuthentication.call(this, CREDENTIAL_TYPE, options);
  }
  throw new Error(
    'Upload Shopify images: authenticated HTTP not available in Code node on this n8n version. ' +
      'Use HTTP Request node with Split In Batches (size 1) + Wait 2s instead.',
  );
}

async function postImage(row, attempt) {
  const productId = row.product_id;
  const payload = row.shopify_image_payload;
  if (!productId) throw new Error('Upload Shopify images: missing product_id');
  if (!payload?.src && !payload?.attachment) {
    throw new Error('Upload Shopify images: missing shopify_image_payload');
  }

  try {
    return await shopifyPost.call(this, { image: payload }, productId);
  } catch (err) {
    if (is409(err) && attempt < 8) {
      await sleep(2000 + attempt * 1500);
      return postImage.call(this, row, attempt + 1);
    }
    throw err;
  }
}

const prepared = $input.all().map((i) => i.json);
if (!prepared.length) {
  throw new Error('Upload Shopify images: no items from Prepare Shopify image upload');
}

prepared.sort((a, b) => Number(a.image_index ?? 0) - Number(b.image_index ?? 0));

const out = [];
for (let i = 0; i < prepared.length; i++) {
  if (i > 0) await sleep(2500);
  const row = prepared[i];
  const res = await postImage.call(this, row, 0);
  out.push({
    json: {
      ...(typeof res === 'object' && res ? res : { raw: res }),
      image_role: row.image_role,
      image_index: row.image_index,
      image_src: row.image_src,
      upload_via_src: row.upload_via_src,
    },
  });
}

return out;
