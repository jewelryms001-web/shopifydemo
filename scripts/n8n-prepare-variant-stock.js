// n8n Code node: "Prepare variant stock updates"
// Mode: Run once for all items — after Get Shopify location.
// That HTTP node reads inventory_levels for the new variant (read_inventory).
// It must not call /locations.json — that needs read_locations, which this app does not have.
// Shopify API 2025-01 ignores variant.inventory_quantity; the set node uses inventory_levels/set.

const created = $('Create a product').first().json;
const plan = $('Build Shopify product').first().json;
const updates = plan.inventory_updates || [];
const variants = created.variants || [];

if (variants.length === 0) {
  throw new Error('Shopify product has no variants after create');
}

let locationId = null;
try {
  const locRes = $('Get Shopify location').first().json || {};
  const levels = Array.isArray(locRes.inventory_levels) ? locRes.inventory_levels : [];
  const hit = levels.find((level) => level && level.location_id);
  if (hit) locationId = hit.location_id;
} catch (err) {
  throw new Error(`Get Shopify location did not run: ${err.message || err}`);
}
if (!locationId) {
  throw new Error(
    'No inventory level on the new variant. Shopify did not attach it to a location, so stock cannot be set without read_locations.',
  );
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
