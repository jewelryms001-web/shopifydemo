// Injected into n8n "List product images for Shopify" — one item per URL (front, back, material).
// n8n UI: Mode = "Run once for all items" (single execution outputs 3 items).

const productId = $('Create a product').first().json.id;
const resolve = $('Resolve product image').first().json || {};

function addUnique(list, role, url) {
  const u = String(url || '').trim();
  if (!u || !/^https?:\/\//i.test(u)) return;
  if (list.some((x) => x.url === u)) return;
  list.push({ role, url });
}

const items = [];
if (Array.isArray(resolve.product_image_urls)) {
  for (const entry of resolve.product_image_urls) {
    if (typeof entry === 'string') addUnique(items, 'view', entry);
    else if (entry?.url) addUnique(items, entry.role || 'view', entry.url);
  }
}

addUnique(items, 'front', resolve.frontUrl);
addUnique(items, 'front', resolve.data?.image?.url || resolve.data?.url || resolve.image_upload_url);
addUnique(items, 'side', resolve.sideUrl);
addUnique(items, 'back', resolve.backUrl);
addUnique(items, 'material', resolve.materialUrl);

if (!items.length) {
  throw new Error('List product images: no front/back/material URLs on Resolve product image');
}

return items.map((item, image_index) => ({
  json: {
    product_id: productId,
    image_url: item.url,
    image_role: item.role,
    image_index,
    image_count: items.length,
  },
}));
