// n8n Code node: "Merge ImgBB view metadata"
// Mode: Run once for each item — after Upload AI view to ImgBB.
// ImgBB response replaces json; re-attach view_role from Stamp (same item index).

const imgbb = $input.item.json || {};
const idx = typeof $itemIndex === 'number' ? $itemIndex : 0;

let stamp = {};
try {
  stamp = $('Stamp view binary name').all()[idx]?.json || $('Stamp view binary name').item?.json || {};
} catch {
  stamp = {};
}

let build = {};
try {
  build = $('Build mannequin view jobs').all()[idx]?.json || {};
} catch {
  build = {};
}

const order = ['front', 'side', 'material'];
const view_role = String(
  stamp.view_role || build.view_role || imgbb.view_role || order[idx] || '',
)
  .trim()
  .toLowerCase();
const generation_key = String(
  stamp.generation_key || build.generation_key || imgbb.generation_key || '',
).trim();

if (!view_role) {
  throw new Error(`Merge ImgBB view metadata: could not resolve view_role for item #${idx}`);
}

return {
  json: {
    ...imgbb,
    view_role,
    generation_key: generation_key || `item-${idx}-${view_role}`,
    view_index: idx,
  },
};
