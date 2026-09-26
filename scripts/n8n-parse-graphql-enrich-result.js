// Injected into n8n "Parse GraphQL enrich result" Code node.
const res = $input.first().json;
const prep = $('Prepare Shopify GraphQL enrich').first().json;
const errors = [];

function collect(branch) {
  if (!branch) return;
  for (const e of branch.userErrors || []) {
    if (e?.message) errors.push(e.message);
  }
}

collect(res.data?.setCategory);
collect(res.data?.setDisclosures);
if (res.errors?.length) {
  for (const e of res.errors) errors.push(e.message || JSON.stringify(e));
}

let shopifyType = String(prep.shopify_type || '').trim();
let categoryGid = String(prep.category_gid || '').trim();
let categoryLabel = String(prep.category_label || '').trim();

try {
  const built = $('Build Shopify product').first().json;
  if (!shopifyType) {
    shopifyType = String(built?.shopify_payload?.product?.product_type || '').trim();
  }
  if (!categoryGid) categoryGid = String(built?.category_gid || '').trim();
} catch {
  /* Build node may be unreachable on some branches */
}

return [{
  json: {
    graphql_ok: errors.length === 0,
    graphql_errors: errors.join(' | ') || '',
    category_gid: categoryGid,
    category_label: categoryLabel,
    shopify_type: shopifyType,
    disclosures_set: Boolean(prep.disclosures),
  },
}];
