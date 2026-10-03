// Injected into n8n "Shopify image result" — aggregate all uploads (front + back + material).
const productId = $('Create a product').first().json.id;
const resolve = $('Resolve product image').first().json || {};
const uploads = $input.all().map((i) => i.json);

const shopifyUrls = [];
for (const u of uploads) {
  const src = String(u?.image?.src || u?.src || '').trim();
  if (src && !shopifyUrls.includes(src)) shopifyUrls.push(src);
}

const fallback =
  resolve.data?.image?.url || resolve.data?.url || resolve.image_upload_url || '';
const primary = shopifyUrls[0] || fallback;
const onShopifyCdn = primary.includes('cdn.shopify.com') || primary.includes('shopifycdn.com');

return [{
  json: {
    product_id: productId,
    shopify_image_url: primary,
    shopify_image_urls: shopifyUrls,
    shopify_images_uploaded: shopifyUrls.length,
    shopify_image_ready: onShopifyCdn,
    image_source: onShopifyCdn ? 'shopify_cdn' : (shopifyUrls.length ? 'shopify_attachment' : 'hosted_fallback'),
    generated_front_url: resolve.frontUrl || primary,
    generated_back_url: resolve.backUrl || '',
    generated_material_url: resolve.materialUrl || '',
  },
}];
