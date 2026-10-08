// Injected into n8n "Shopify image result" — aggregate all uploads (front + back + material).
const productId = $('Create a product').first().json.id;
const resolve = $('Resolve product image').first().json || {};
const gatewayMannequin = Boolean(resolve.gateway_mannequin_views);

function srcOf(u) {
  return String(u?.image?.src || u?.src || u?.shopify_cdn_src || '').trim();
}

function withSrc(list) {
  return (list || []).filter((u) => srcOf(u));
}

const candidates = [];

try {
  const sd = $getWorkflowStaticData('global');
  if (String(sd.shopifyImageProductId || '') === String(productId) && Array.isArray(sd.shopifyImageUploads)) {
    candidates.push(sd.shopifyImageUploads.map((u) => ({ image: { src: u.src }, ...u })));
  }
} catch {
  /* static data unavailable */
}

try {
  candidates.push(
    $('Upload image to Shopify')
      .all()
      .map((i) => i.json),
  );
} catch {
  /* node did not run */
}

try {
  candidates.push(
    $('Remember Shopify image upload')
      .all()
      .map((i) => i.json),
  );
} catch {
  /* node not in this workflow yet */
}

candidates.push($input.all().map((i) => i.json));

let uploads = [];
for (const list of candidates) {
  if (withSrc(list).length > withSrc(uploads).length) uploads = list;
}

const shopifyUrls = [];
for (const u of uploads) {
  const src = srcOf(u);
  if (src && !shopifyUrls.includes(src)) shopifyUrls.push(src);
}

const onShopifyCdn = (url) =>
  url.includes('cdn.shopify.com') || url.includes('shopifycdn.com');

const cdnUrls = shopifyUrls.filter(onShopifyCdn);
const inputLooksLikeBatchList = uploads.some((u) => u?.image_url && !srcOf(u));

if (gatewayMannequin) {
  const uploadRuns = withSrc(uploads).length;
  if (uploadRuns < 3) {
    throw new Error(
      `Gateway mannequin: expected 3 Shopify image uploads, got ${uploadRuns}. ` +
        (inputLooksLikeBatchList
          ? 'Shopify image result received the Cloudinary list item from Batch Shopify images, so Upload never ran. '
          : '') +
        'On Batch Shopify images the TOP output is **done** (connect only to Shopify image result). ' +
        'The BOTTOM output is **loop** (connect to Download ImgBB for Shopify → Prepare → Upload image to Shopify → Remember Shopify image upload → Wait → back into Batch). ' +
        'Do NOT connect the loop output to Shopify image result.',
    );
  }
  if (cdnUrls.length < 3) {
    throw new Error(
      `Expected 3 Shopify CDN urls, got ${cdnUrls.length}. ` +
        `Responses: ${shopifyUrls.join(' | ') || '(none)'}. ` +
        'Check Upload image to Shopify (HTTP) credentials and 409 retries.',
    );
  }
}

const fallback =
  resolve.data?.image?.url || resolve.data?.url || resolve.image_upload_url || '';
const primary = cdnUrls[0] || (gatewayMannequin ? '' : shopifyUrls[0] || fallback);

try {
  const sd = $getWorkflowStaticData('global');
  if (String(sd.shopifyImageProductId || '') === String(productId)) {
    sd.shopifyImageUploads = [];
  }
} catch {
  /* ignore */
}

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
