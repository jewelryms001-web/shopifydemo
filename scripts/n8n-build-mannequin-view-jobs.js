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
const vision = String(visionText());
const kind = productClass(row);

const color = String(row.Colors || '').trim();

// Image edits run before the listing title is rewritten. Everlane titles such as
// "Washed Poplin Shirt" and "The Classic Short-Sleeve Shirt in Linen" do not say
// plaid or stripe, so the photo has to name the cloth. Analyze image returns
// surface + surface_note. A raw vision dump is not pasted into the edit: a
// one-word color ("blue", "white") makes the model paint a solid shirt.
function visionCloth(raw) {
  const text = String(raw || '');
  let obj = {};
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      obj = JSON.parse(text.slice(start, end + 1));
    } catch {
      obj = {};
    }
  }
  const surface = String(obj.surface || '')
    .toLowerCase()
    .trim();
  const note = String(obj.surface_note || '')
    .replace(/\s+/g, ' ')
    .trim();
  const facts = Array.isArray(obj.verified_facts) ? obj.verified_facts.join(' ') : '';
  const blob = `${surface} ${note} ${facts}`.toLowerCase();
  let cloth = '';
  if (surface === 'stripe' || surface === 'striped' || surface === 'pinstripe') cloth = 'stripe';
  else if (surface === 'check' || surface === 'checked' || surface === 'plaid') cloth = 'check';
  else if (surface === 'print' || surface === 'printed' || surface === 'pattern' || surface === 'patterned')
    cloth = 'print';
  else if (surface === 'solid') cloth = 'solid';
  else if (/\b(pinstripes?|pinstriped|stripes?|striped)\b/.test(blob)) cloth = 'stripe';
  else if (/\b(plaids?|checks?|checked|ginghams?|tartans?|windowpanes?)\b/.test(blob)) cloth = 'check';
  else if (/\b(prints?|printed|florals?|paisleys?|polka|dots?)\b/.test(blob)) cloth = 'print';
  return { kind: cloth, note: note.slice(0, 180) };
}

function preferCloth(titleKind, visionKind) {
  const title = titleKind === 'photo' ? '' : titleKind;
  const vision = visionKind === 'photo' ? '' : visionKind;
  if (vision === 'stripe' || vision === 'check') return vision;
  if (title === 'stripe' || title === 'check') return title;
  if (vision === 'print' || title === 'print') return 'print';
  if (vision === 'solid' || title === 'solid') return 'solid';
  return 'photo';
}

// High and low quality both obey the nouns in the prompt. Say "stripe" or
// "check" only when the title or the vision step actually saw that cloth.
function colorParts(raw) {
  return String(raw || '')
    .split(/\s*\/\s*|\s+and\s+/i)
    .map((s) => s.trim())
    .filter(Boolean);
}

function surfaceSpec(titleText, colorText, productKind, forcedKind, clothNote) {
  const blob = `${titleText} ${colorText}`.toLowerCase();
  const force = String(forcedKind || '').toLowerCase();
  const stripe =
    force === 'stripe' ||
    (force !== 'check' &&
      force !== 'print' &&
      force !== 'solid' &&
      /\b(pinstripes?|pinstriped|stripes?|striped)\b/.test(blob));
  const check =
    !stripe &&
    (force === 'check' ||
      (force !== 'print' &&
        force !== 'solid' &&
        /\b(plaids?|checks?|checked|ginghams?|tartans?|windowpanes?)\b/.test(blob)));
  const printed =
    !stripe &&
    !check &&
    (force === 'print' ||
      (force !== 'solid' &&
        /\b(prints?|printed|florals?|paisleys?|polka|dots?|camos?|argyles?|houndstooths?|herringbones?|graphics?|motifs?)\b/.test(
          blob,
        )));
  const parts = colorParts(colorText).filter((p) => !/^(multi|multicolou?r|pattern|print)$/i.test(p));
  const photoNote = String(clothNote || '').trim();
  const named =
    parts.length >= 2
      ? `Named colors that must both stay visible: ${parts.join(' and ')}.`
      : '';
  const plainFail =
    parts.length >= 2
      ? `A plain ${parts[0]} shirt or a plain ${parts[1]} shirt is a failed edit.`
      : 'A plain solid shirt is a failed edit.';
  const stripePanels =
    productKind === 'clothing'
      ? 'The stripes continue across the body, sleeves, collar, and pocket.'
      : 'The stripes continue across every visible surface.';

  if (stripe) {
    const surfaceRule = [
      'STRIPED cloth. The lines are the product, not noise and not a weave.',
      'Copy the same direction, the same thickness, and the same spacing as the attached photo.',
      'Keep the lines thin. Do not widen them into bold bands and do not fade them out.',
      'Copy both colors from the attached photo. Do not drop the lighter color and do not drop the darker color.',
      named,
      stripePanels,
      'Do not turn the cloth into a plain white shirt, a plain solid shirt, or a different design.',
      photoNote ? `Cloth in the photo: ${photoNote}` : '',
      plainFail,
    ]
      .filter(Boolean)
      .join(' ');
    return {
      kind: 'stripe',
      patterned: true,
      surfaceRule,
      frontSurface: `The front keeps those thin stripes at the same direction, thickness, and spacing. ${plainFail}`,
      sideSurface: `The side keeps those thin stripes continuing around the form at the same spacing. A plain panel is a failed edit. ${plainFail}`,
    };
  }

  if (check) {
    const surfaceRule = [
      'CHECKED cloth. Keep the same grid, the same square size, and the same color order as the attached photo.',
      parts.length >= 2 ? named : 'Keep every color in the grid. Do not dye the shirt one flat color.',
      photoNote ? `Cloth in the photo: ${photoNote}` : '',
      'Do not turn the check into stripes and do not turn it into a solid color.',
      'A plain shirt is a failed edit.',
    ]
      .filter(Boolean)
      .join(' ');
    return {
      kind: 'check',
      patterned: true,
      surfaceRule,
      frontSurface: 'The front keeps the same check grid and color order. A plain shirt is a failed edit.',
      sideSurface: 'The check continues on the side at the same square size. A plain panel is a failed edit.',
    };
  }

  if (printed) {
    const surfaceRule = [
      'PATTERNED cloth. Keep the same print, the same scale, and the same color order.',
      named,
      'Do not invent a different design and do not turn it into a solid color.',
    ]
      .filter(Boolean)
      .join(' ');
    return {
      kind: 'print',
      patterned: true,
      surfaceRule,
      frontSurface: 'The print and colors stay identical to the photo.',
      sideSurface: 'The print continues on the side. Do not replace it with a plain panel.',
    };
  }

  if (force === 'solid') {
    return {
      kind: 'solid',
      patterned: false,
      surfaceRule:
        'SOLID color cloth. One color only. Do not add a check, stripe, plaid, windowpane, dot, motif, or print. A fine weave is not a pattern. Do not enlarge the weave into lines or shapes.',
      frontSurface: 'The front stays the same solid color as the photo. Do not add stripes.',
      sideSurface: 'The side stays the same solid color. Do not decorate it.',
    };
  }

  return {
    kind: 'photo',
    patterned: false,
    surfaceRule:
      'CLOTH FROM THE ATTACHED PHOTO. Copy that cloth exactly. Do not recolor it. Do not remove lines or a grid that are visible in the photo. Do not add lines or a grid that are not in the photo. Do not replace the cloth with one flat color.',
    frontSurface: 'The front keeps the cloth from the attached photo. Do not dye it one flat color.',
    sideSurface: 'The side keeps the same cloth. Do not replace it with one flat color.',
  };
}

const seenVision = visionCloth(vision);
const lock = [
  `Product: ${title}`,
  category ? `Category: ${category}` : '',
  'Copy the colors from the attached photo. A color name is not a dye color.',
  seenVision.note ? `Cloth in the photo: ${seenVision.note}` : '',
]
  .filter(Boolean)
  .join('. ');

const titleSpec = surfaceSpec(title, color, kind);
const chosenKind = preferCloth(titleSpec.kind, seenVision.kind);
const spec = surfaceSpec(title, color, kind, chosenKind, seenVision.note);
const clothingRule =
  spec.kind === 'stripe'
    ? 'Clothing: keep the exact garment, collar, sleeves, cuffs, buttons, seams, stitching, length, and proportions. The lines stay on the cloth. The cloth may follow the mannequin pose.'
    : spec.kind === 'solid'
      ? 'Clothing: keep the exact garment, color, collar, sleeves, cuffs, buttons, seams, stitching, length, and proportions. The cloth may follow the mannequin pose. Do not turn a solid color into a print.'
      : spec.patterned
        ? CLASS_RULES.clothing
        : 'Clothing: keep the exact garment, collar, sleeves, cuffs, buttons, seams, stitching, length, and proportions. Copy the cloth from the attached photo. Do not recolor it.';

const fidelity = [
  'Edit the attached product photo. Change only the display, not the product.',
  'Keep the same shape, proportions, stitching, buttons, zippers, logos, hardware, and accessories.',
  'Do not redesign, recolor, or invent parts that are hidden.',
  kind === 'clothing' ? clothingRule : CLASS_RULES[kind],
  `LOCK: ${lock}.`,
].join(' ');

const sideCamera = [
  'SIDE VIEW ONLY.',
  'Remove the person.',
  'Headless white mannequin turned 90 degrees into a strict side profile.',
  'Exactly one sleeve is visible.',
  'The button placket is at the front edge of the body, not down the center of the picture.',
  'The chest pocket is not facing the camera.',
  'Two sleeves visible, or a chest pocket facing the camera, is a failed edit.',
  'Plain light-grey background, no face.',
].join(' ');

const views = [
  {
    view_role: 'front',
    sheet_column: 'Generated Front URL',
    use_source_photo: false,
    prompt: `${spec.surfaceRule} ${fidelity} Output: remove the person. Headless white mannequin, front view, full product, plain light-grey background, no face, no extra props. Repeat the LOCK. ${spec.frontSurface} ${spec.surfaceRule}`,
  },
  {
    view_role: 'side',
    sheet_column: 'Generated Back URL',
    use_source_photo: false,
    prompt: `${spec.surfaceRule} ${fidelity} Output: ${sideCamera} Repeat the LOCK. ${spec.sideSurface} ${spec.surfaceRule}`,
    side_retry_prompt: [
      spec.surfaceRule,
      'SIDE VIEW RETRY. The last picture was a front view and is rejected.',
      'Edit the attached competitor photo. Do not edit the front mannequin picture.',
      sideCamera,
      'Copy the cloth from the attached photo. Do not recolor it.',
    ].join(' '),
  },
  {
    view_role: 'material',
    sheet_column: 'Generated Material URL',
    use_source_photo: true,
    prompt: `${spec.surfaceRule} This view is the real competitor photo, cropped. Do not generate a replacement.`,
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
