// n8n Code node: "Merge Cloudinary view metadata"
// Mode: Run once for each item — after Upload AI view to Cloudinary.
// Ensures view_role survives even if upstream json was trimmed.

const uploaded = $input.item.json || {};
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
  uploaded.view_role || stamp.view_role || build.view_role || order[idx] || '',
)
  .trim()
  .toLowerCase();
const generation_key = String(
  uploaded.generation_key || stamp.generation_key || build.generation_key || '',
).trim();

const url = String(
  uploaded.secure_url ||
    uploaded.data?.url ||
    uploaded.data?.display_url ||
    uploaded.data?.image?.url ||
    '',
).trim();

if (!view_role) {
  throw new Error(`Merge Cloudinary view metadata: could not resolve view_role for item #${idx}`);
}
if (!url) {
  throw new Error(`Merge Cloudinary view metadata: missing URL for view_role=${view_role}`);
}

return {
  json: {
    ...uploaded,
    view_role,
    generation_key: generation_key || `item-${idx}-${view_role}`,
    view_index: idx,
    secure_url: url,
    data: {
      image: { url },
      url,
      display_url: url,
    },
  },
};
