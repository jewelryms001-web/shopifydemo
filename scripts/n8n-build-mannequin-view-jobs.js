// n8n Code node: "Build mannequin view jobs"
// Mode: Run once for all items — outputs exactly 3 items (front, side, material).
// Each item carries the competitor product photo in binary.data so
// "Generate mannequin view" (Edit Image, gpt-image-1-mini) can see it.
// Do NOT pass one view's Cloudinary URL into the other views.

function activeRow() {
  try {
    return $('Active product row').first().json || {};
  } catch {
    return {};
  }
}

function visionText() {
  try {
    const a = $('Analyze image').first().json;
    return (
      a.output?.[0]?.content?.[0]?.text ||
      a.text ||
      a.message?.content ||
      JSON.stringify(a)
    );
  } catch {
    return '';
  }
}

function sourceBinary() {
  const names = ['Download image for vision', 'Download image'];
  for (const name of names) {
    try {
      const item = $(name).first();
      if (item?.binary && Object.keys(item.binary).length) return item.binary;
    } catch {
      /* node missing */
    }
  }
  try {
    const item = $input.first();
    if (item?.binary && Object.keys(item.binary).length) return item.binary;
  } catch {
    /* no input binary */
  }
  return null;
}

function productClass(row) {
  const blob = [
    row['Product category'],
    row.Type,
    row.Title,
    row['Source Title'],
    row['Product URL'],
  ]
    .join(' ')
    .toLowerCase();
  if (/shoe|sneaker|boot|footwear|sandal|trainer/.test(blob)) return 'footwear';
  if (/\bbag\b|handbag|backpack|tote|purse/.test(blob)) return 'bag';
  if (/watch|jewel|necklace|bracelet|earring|\bring\b/.test(blob)) return 'jewelry';
  if (/cosmetic|perfume|bottle|lipstick|skincare|packaging/.test(blob)) return 'packaging';
  return 'clothing';
}

const CLASS_RULES = {
  clothing:
    'Clothing: keep the exact garment, fabric look, color, print, embroidery, neckline, collar, sleeves, cuffs, buttons, seams, stitching, length, proportions, and pattern placement. The cloth may follow the mannequin pose. Do not turn it into another style.',
  footwear:
    'Footwear: keep the exact silhouette, upper, sole shape and thickness, colors, laces, straps, buckles, stitching, logo, material, and texture. Do not swap in another shoe.',
  bag:
    'Bag: keep the exact shape, proportions, material, texture, color, pattern, logo, handles, straps, buckles, zippers, pockets, and hardware.',
  jewelry:
    'Watch, jewelry, or accessory: keep the exact shape, size, color, material, surface, dial, hands, markings, stones, chains, straps, clasps, logos, and engravings. Do not simplify.',
  packaging:
    'Cosmetic, bottle, or packaging: keep the exact container, label, logo, typography, colors, graphics, cap, and all visible text. Do not invent replacement text or fake branding.',
};

const row = activeRow();
const runId = String(row._run_id || row.SKU || Date.now()).slice(0, 48);
const title = String(row.Title || row['Source Title'] || 'product').trim();
const category = String(row['Product category'] || row.Type || '').trim();
const vision = String(visionText()).slice(0, 900);
const kind = productClass(row);

const fidelity = [
  'The attached photo is the competitor product. It is the highest-priority reference.',
  'The product must remain the SAME product, not a similar redesign.',
  'Do not change shape, structure, proportions, color, color mix, pattern, print, texture, material, stitching, logo, branding, buttons, zippers, hardware, or accessories.',
  'Do not add or remove decoration, replace a part, or invent details that are not visible.',
  'If a part is hidden in the reference photo, do not guess it.',
  CLASS_RULES[kind],
  'New studio photograph only: plain light-grey background, no human face, no extra props.',
].join(' ');

const facts = `Product: ${title}. Category: ${category || kind}. Visible facts: ${vision || title}.`;

const views = [
  {
    view_role: 'front',
    sheet_column: 'Generated Front URL',
    prompt: `${fidelity} ${facts} Headless white mannequin, front view, full product visible, neutral catalog pose. Camera faces the product. Design stays identical to the reference.`,
  },
  {
    view_role: 'side',
    sheet_column: 'Generated Back URL',
    prompt: `${fidelity} ${facts} Same headless mannequin and the same product, strict side profile. Only the camera angle changes. Do not redesign the product for the side view.`,
  },
  {
    view_role: 'material',
    sheet_column: 'Generated Material URL',
    prompt: `${fidelity} ${facts} Macro close-up of this product's real surface only: same color, weave, print, or material. No mannequin, no face, no new pattern.`,
  },
];

const src = sourceBinary();
let binary;
if (src) {
  const key = src.data ? 'data' : Object.keys(src)[0];
  binary = { data: { ...src[key] } };
}

return views.map((v, index) => ({
  json: {
    ...v,
    view_index: index,
    view_count: views.length,
    generation_key: `${runId}-${v.view_role}-${index}`,
    product_url: String(row['Product URL'] || row.source_product_url || '').trim(),
    sku: String(row.SKU || '').trim(),
    product_class: kind,
    reference_binary: Boolean(binary),
    source_image_url: '',
  },
  ...(binary ? { binary } : {}),
}));
