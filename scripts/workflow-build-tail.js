// Tail for n8n node "Build Shopify product" (appended after VARIANTS + ORG).

const row = $('Active product row').first().json;
const aiRaw = $('AI write listing').first().json;
let listingText = aiRaw.output?.[0]?.content?.[0]?.text || aiRaw.text || '';
listingText = String(listingText).replace(/```json|```/g, '').trim();
let listing;
try {
  listing = JSON.parse(listingText);
} catch (e) {
  throw new Error(`Cannot parse AI listing for Shopify build: ${listingText.slice(0, 200)}`);
}

const built = VARIANTS.buildShopifyPayload(row, listing);
const org = ORG.enrichProduct(built.shopify_payload.product, row, listing);
built.category_gid = org.category_gid;
built.collection_handle = org.collection_handle;
return [{ json: built }];
