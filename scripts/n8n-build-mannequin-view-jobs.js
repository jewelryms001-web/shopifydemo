// n8n Code node: "Build mannequin view jobs"
// Mode: Run once for all items — outputs exactly 3 items (front, side, material).
// Do NOT pass frontUrl into side/material prompts or uploads.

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

const row = activeRow();
const runId = String(row._run_id || row.SKU || Date.now()).slice(0, 48);
const title = String(row.Title || row['Source Title'] || 'fashion garment').trim();
const vision = String(visionText()).slice(0, 1200);

const consistency =
  'New e-commerce photograph, not a copy of competitor pixels. No logos, no text, no watermarks, no human face.';

const base = `${consistency} Garment facts: ${vision || title}. Plain light-grey studio background.`;

const views = [
  {
    view_role: 'front',
    sheet_column: 'Generated Front URL',
    prompt: `${base} Headless white mannequin doll, front view, full torso, neutral catalog pose, garment clearly visible.`,
  },
  {
    view_role: 'side',
    sheet_column: 'Generated Back URL',
    prompt: `${base} Same headless mannequin doll, strict side profile view, same garment and colour, no face.`,
  },
  {
    view_role: 'material',
    sheet_column: 'Generated Material URL',
    prompt: `${base} Macro close-up of fabric texture and weave only. No mannequin, no face, match colour from garment.`,
  },
];

return views.map((v, index) => ({
  json: {
    ...v,
    view_index: index,
    view_count: views.length,
    generation_key: `${runId}-${v.view_role}-${index}`,
    product_url: String(row['Product URL'] || row.source_product_url || '').trim(),
    sku: String(row.SKU || '').trim(),
    // Explicit: never reuse another view's URL as input
    source_image_url: '',
  },
}));
