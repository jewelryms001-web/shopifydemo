// n8n Code node: "Prepare variant stock updates"
// Mode: Run once for all items — after Get Shopify location.
// One item per variant that needs stock. Shopify API 2025-01 ignores
// variant.inventory_quantity; the HTTP node calls inventory_levels/set.

const created = $('Create a product').first().json;
const plan = $('Build Shopify product').first().json;
const updates = plan.inventory_updates || [];
const variants = created.variants || [];

if (variants.length === 0) {
  throw new Error('Shopify product has no variants after create');
}

let locationId = null;
let locationName = '';
try {
  const locRes = $('Get Shopify location').first().json || {};
  const list = Array.isArray(locRes.locations) ? locRes.locations : [];
  const active = list.filter((l) => l && l.active !== false);
  const preferred =
    active.find((l) => /^shop location$/i.test(String(l.name || '').trim())) ||
    active.find((l) => /shop/i.test(String(l.name || ''))) ||
    active[0] ||
    list[0];
  if (preferred && preferred.id) {
    locationId = preferred.id;
    locationName = String(preferred.name || '');
  }
} catch (err) {
  throw new Error(`Get Shopify location did not run: ${err.message || err}`);
}
if (!locationId) {
  throw new Error('No active Shopify location. Stock cannot be set.');
}

const bySku = {};
for (const u of updates) {
  if (u && u.sku) bySku[String(u.sku)] = u;
}

const items = [];
for (let i = 0; i < variants.length; i++) {
  const v = variants[i];
  const u = bySku[String(v.sku || '')] || updates[i] || updates[0] || {};
  const qty = Number(u.inventory_quantity ?? 0);
  if (!Number.isFinite(qty) || qty <= 0) continue;
  const inventoryItemId = v.inventory_item_id;
  if (!inventoryItemId) {
    throw new Error(`Variant ${v.sku || v.id} has no inventory_item_id — cannot set stock`);
  }
  items.push({
    json: {
      variant_id: v.id,
      inventory_item_id: inventoryItemId,
      location_id: locationId,
      location_name: locationName,
      sku: v.sku,
      inventory_quantity: qty,
      multi_variant: plan.multi_variant,
      variant_profile: plan.variant_profile,
      variant_count: plan.variant_count,
    },
  });
}

if (items.length === 0) {
  return [{
    json: {
      skipped: true,
      reason: 'no inventory — Qty each variant is 0',
      location_id: locationId,
    },
  }];
}
return items;
