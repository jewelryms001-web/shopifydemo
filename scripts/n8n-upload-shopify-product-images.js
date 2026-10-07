// n8n Code node: "Upload image to Shopify" (replaces HTTP Request for multi-image)
// Mode: Run once for all items — uploads sequentially with delay + 409 retry.
// Credentials: same Shopify OAuth2 as the old HTTP node ("Shopify account").

const SHOP_HOST = '8kqexi-2j.myshopify.com';

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function is409(err) {
  const msg = String(err?.message || err || '').toLowerCase();
  return msg.includes('409') || msg.includes('currently being modified');
}

async function postImage(row, attempt) {
  const productId = row.product_id;
  const payload = row.shopify_image_payload;
  if (!productId) throw new Error('Upload Shopify images: missing product_id');
  if (!payload?.src && !payload?.attachment) {
    throw new Error('Upload Shopify images: missing shopify_image_payload');
  }

  try {
    return await this.helpers.requestWithAuthentication.call(this, 'shopifyOAuth2Api', {
      method: 'POST',
      url: `https://${SHOP_HOST}/admin/api/2025-01/products/${productId}/images.json`,
      body: { image: payload },
      json: true,
    });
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
