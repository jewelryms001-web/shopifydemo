// Injected into n8n "List product images for Shopify" — one item per URL (front, back, material).
// n8n UI: Mode = "Run once for all items" (single execution outputs 3 items).

const productId = $('Create a product').first().json.id;
const resolve = $('Resolve product image').first().json || {};
const gatewayMannequin = Boolean(resolve.gateway_mannequin_views);

try {
  const sd = $getWorkflowStaticData('global');
  sd.shopifyImageProductId = String(productId);
  sd.shopifyImageUploads = [];
} catch {
  /* static data unavailable */
}

function sheetViewUrls() {
  try {
    const row = $('Active product row').first().json || {};
    return {
      front: String(row['Generated Front URL'] || '').trim(),
      side: String(row['Generated Back URL'] || '').trim(),
      material: String(row['Generated Material URL'] || '').trim(),
    };
  } catch {
    return { front: '', side: '', material: '' };
  }
}

function addUnique(list, role, url) {
  const u = String(url || '').trim();
  if (!u || !/^https?:\/\//i.test(u)) return;
  if (list.some((x) => x.url === u)) return;
  list.push({ role, url: u });
}

const items = [];

if (Array.isArray(resolve.product_image_urls) && resolve.product_image_urls.length) {
  for (const entry of resolve.product_image_urls) {
    if (typeof entry === 'string') addUnique(items, 'view', entry);
    else if (entry?.url) addUnique(items, entry.role || 'view', entry.url);
  }
}

const sheetUrls = sheetViewUrls();

if (!gatewayMannequin || !items.length) {
  addUnique(items, 'front', resolve.frontUrl);
  addUnique(items, 'front', resolve.data?.image?.url || resolve.data?.url || resolve.image_upload_url);
  addUnique(items, 'side', resolve.sideUrl);
  addUnique(items, 'back', resolve.backUrl);
  addUnique(items, 'material', resolve.materialUrl);
}

if (gatewayMannequin) {
  addUnique(items, 'front', sheetUrls.front);
  addUnique(items, 'side', sheetUrls.side);
  addUnique(items, 'material', sheetUrls.material);
}

if (!items.length) {
  throw new Error('List product images: no front/back/material URLs on Resolve product image');
}

if (gatewayMannequin) {
  const byRole = {};
  for (const item of items) {
    const role = String(item.role || '').toLowerCase();
    if (role === 'back') {
      byRole.side = byRole.side || item.url;
      continue;
    }
    if (role === 'view') {
      throw new Error(
        'Gateway mannequin path requires product_image_urls with roles front, side, material. ' +
          'Re-import Pack gateway mannequin views from repo.',
      );
    }
    if (byRole[role]) {
      throw new Error(`List product images: duplicate role ${role}`);
    }
    byRole[role] = item.url;
  }
  const required = ['front', 'material'];
  for (const role of required) {
    if (!byRole[role]) {
      throw new Error(
        `Gateway mannequin missing ${role} URL on Resolve product image. Got roles: ${Object.keys(byRole).join(', ')}`,
      );
    }
  }
  const roles = byRole.side ? ['front', 'side', 'material'] : ['front', 'material'];
  const urls = roles.map((r) => byRole[r]);
  if (new Set(urls).size !== urls.length) {
    throw new Error(
      'Gateway mannequin image URLs must be different files. ' + `Got: ${urls.join(' | ')}`,
    );
  }
  return roles.map((role, image_index) => ({
    json: {
      product_id: productId,
      image_url: byRole[role],
      image_role: role,
      image_index,
      image_count: roles.length,
      gateway_mannequin_views: true,
    },
  }));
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
