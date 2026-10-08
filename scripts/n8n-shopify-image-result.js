// Injected into n8n "Shopify image result" — aggregate all uploads (front + back + material).
const productId = $('Create a product').first().json.id;
const resolve = $('Resolve product image').first().json || {};
const gatewayMannequin = Boolean(resolve.gateway_mannequin_views);

let uploads = [];
try {
  uploads = $('Upload image to Shopify')
    .all()
    .map((i) => i.json);
} catch {
  uploads = [];
}
if (!uploads.length) {
  uploads = $input.all().map((i) => i.json);
}

const shopifyUrls = [];
for (const u of uploads) {
  const src = String(u?.image?.src || u?.src || '').trim();
  if (src && !shopifyUrls.includes(src)) shopifyUrls.push(src);
}

const onShopifyCdn = (url) =>
  url.includes('cdn.shopify.com') || url.includes('shopifycdn.com');

const cdnUrls = shopifyUrls.filter(onShopifyCdn);

if (gatewayMannequin) {
  const uploadRuns = uploads.filter((u) => u?.image?.src || u?.src).length;
  if (uploadRuns < 3) {
    throw new Error(
      `Gateway mannequin: expected 3 Shopify image uploads, got ${uploadRuns}. ` +
        'Wire Batch Shopify images: **Loop** → Download → Prepare → Upload → Wait → back to Batch. ' +
        '**Done** → Shopify image result only. Do NOT connect Update sheet Shopify URLs to Wait.',
    );
  }
  if (cdnUrls.length < 1) {
    throw new Error(
      'No images on Shopify CDN after upload. Check Upload image to Shopify (HTTP) credentials and 409 retries.',
    );
  }
}

const fallback =
  resolve.data?.image?.url || resolve.data?.url || resolve.image_upload_url || '';
const primary = cdnUrls[0] || shopifyUrls[0] || fallback;

return [{
  json: {
    product_id: productId,
    shopify_image_url: primary,
    shopify_image_urls: cdnUrls.length ? cdnUrls : shopifyUrls,
    shopify_images_uploaded: cdnUrls.length || shopifyUrls.length,
    shopify_image_ready: onShopifyCdn(primary),
    image_source: onShopifyCdn(primary)
      ? 'shopify_cdn'
      : shopifyUrls.length
        ? 'shopify_attachment'
        : 'hosted_fallback',
    generated_front_url: resolve.frontUrl || primary,
    generated_back_url: resolve.backUrl || '',
    generated_material_url: resolve.materialUrl || '',
  },
}];
