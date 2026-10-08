// n8n Code node: "Build mannequin view jobs"
// Mode: Run once for all items — outputs exactly 3 items (front, side, material).
// Front and side carry the competitor photo in binary.data for
// "Generate mannequin view" (Edit Image, gpt-image-1-mini, quality low).
// Material sets use_source_photo so the IF node skips the model and uploads
// the real photo (Cloudinary center-crop). That keeps checks, colors, and weave.
// Gateway hides "Input fidelity: high" on gpt-image-1-mini — leave it on low.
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

const color = String(row.Colors || '').trim();
const seen = String(vision || '').replace(/\s+/g, ' ').trim().slice(0, 240);
const lock = [
  `Product: ${title}`,
  category ? `Category: ${category}` : '',
  color ? `Colorway: ${color}` : '',
  seen ? `Seen in the photo: ${seen}` : '',
]
  .filter(Boolean)
  .join('. ');

// High quality obeys the words "pattern" and "print". A solid oxford then grows a
// windowpane or a dot motif. Only say those words when the listing is actually patterned.
const patternBlob = `${title} ${color}`.toLowerCase();
const patterned =
  /\b(plaids?|checks?|checked|ginghams?|stripes?|striped|prints?|printed|florals?|paisleys?|polka|dots?|camos?|argyles?|houndstooths?|herringbones?|graphics?|motifs?|tartans?|windowpanes?|patterns?)\b/.test(
    patternBlob,
  );

const surfaceRule = patterned
  ? 'PATTERNED cloth. Keep the same print, the same scale, and the same color order. Do not invent a different pattern and do not turn it into a solid color.'
  : 'SOLID color cloth. One color only. Do not add a check, stripe, plaid, windowpane, dot, motif, or print. A fine weave is not a pattern. Do not enlarge the weave into lines or shapes.';

const clothingRule = patterned
  ? CLASS_RULES.clothing
  : 'Clothing: keep the exact garment, color, collar, sleeves, cuffs, buttons, seams, stitching, length, and proportions. The cloth may follow the mannequin pose. Do not turn a solid color into a print.';

const fidelity = [
  'Edit the attached product photo. Change only the display, not the product.',
  'Keep the same shape, proportions, color, stitching, buttons, zippers, logos, hardware, and accessories.',
  surfaceRule,
  'Do not redesign, recolor, or invent parts that are hidden.',
  kind === 'clothing' ? clothingRule : CLASS_RULES[kind],
  `LOCK: ${lock}.`,
].join(' ');

const frontSurface = patterned
  ? 'The pattern and colors stay identical to the photo.'
  : 'The front stays the same solid color as the photo.';
const sideSurface = patterned
  ? 'The print continues on the side. Do not replace it with a plain panel.'
  : 'The side stays the same solid color. Do not decorate it.';

const views = [
  {
    view_role: 'front',
    sheet_column: 'Generated Front URL',
    use_source_photo: false,
    prompt: `${fidelity} Output: headless white mannequin, front view, full product, plain light-grey background, no face, no extra props. Repeat the LOCK. ${frontSurface}`,
  },
  {
    view_role: 'side',
    sheet_column: 'Generated Back URL',
    use_source_photo: false,
    prompt: `${fidelity} Output: the same product on the same headless mannequin, strict side profile, plain light-grey background. ${sideSurface} Repeat the LOCK.`,
  },
  {
    view_role: 'material',
    sheet_column: 'Generated Material URL',
    use_source_photo: true,
    prompt: `${fidelity} This view is the real photo, not a new drawing. Do not generate a replacement pattern.`,
  },
];

const src = sourceBinary();
if (!src) {
  throw new Error(
    'Build mannequin view jobs: competitor photo is missing. Download image for vision must run first.',
  );
}
const binKey = src.data ? 'data' : Object.keys(src)[0];
const binary = { data: { ...src[binKey] } };

return views.map((v, index) => ({
  json: {
    ...v,
    use_source_photo: v.view_role === 'material',
    view_index: index,
    view_count: views.length,
    generation_key: `${runId}-${v.view_role}-${index}`,
    product_url: String(row['Product URL'] || row.source_product_url || '').trim(),
    sku: String(row.SKU || '').trim(),
    product_class: kind,
    reference_binary: true,
    source_image_url: '',
  },
  binary,
}));
