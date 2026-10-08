// n8n Code node: "Remember Shopify image upload"
// Mode: Run once for each item — between Upload image to Shopify and Wait.
// $('Upload image to Shopify').all() is empty on the Batch "done" output, so keep CDN urls here.

const productId = String($('Create a product').first().json.id || '');
const src = String($json?.image?.src || $json?.src || '').trim();

let role = 'view';
let index = 0;
try {
  const prep = $('Prepare Shopify image upload').item?.json || {};
  role = String(prep.image_role || role);
  index = Number(prep.image_index ?? 0);
} catch {
  /* paired item may be missing */
}

const sd = $getWorkflowStaticData('global');
if (sd.shopifyImageProductId !== productId) {
  sd.shopifyImageProductId = productId;
  sd.shopifyImageUploads = [];
}
if (!Array.isArray(sd.shopifyImageUploads)) sd.shopifyImageUploads = [];
if (src && !sd.shopifyImageUploads.some((u) => u.src === src)) {
  sd.shopifyImageUploads.push({ src, role, index });
}

return {
  json: {
    ...$json,
    shopify_cdn_src: src,
    image_role: role,
    image_index: index,
    remembered_uploads: sd.shopifyImageUploads.length,
  },
};
