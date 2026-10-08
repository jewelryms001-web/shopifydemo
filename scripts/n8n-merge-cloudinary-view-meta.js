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

function buildJobs() {
  try {
    return $('Build mannequin view jobs').all().map((item) => item.json || {});
  } catch {
    return [];
  }
}

let build = {};
try {
  const jobs = buildJobs();
  const hinted = String(uploaded.view_role || stamp.view_role || '').trim().toLowerCase();
  build =
    jobs.find((job) => String(job.view_role || '').trim().toLowerCase() === hinted) ||
    jobs[idx] ||
    {};
} catch {
  build = {};
}

function fabricCrop(url) {
  const marker = '/image/upload/';
  if (!url.includes(marker) || url.includes('/image/upload/c_crop,')) return url;
  return url.replace(
    marker,
    '/image/upload/c_crop,g_center,w_0.45,h_0.45/c_limit,w_1600/',
  );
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

const useSource = Boolean(
  uploaded.use_source_photo || stamp.use_source_photo || build.use_source_photo,
);
const finalUrl = useSource && view_role === 'material' ? fabricCrop(url) : url;

return {
  json: {
    ...uploaded,
    view_role,
    use_source_photo: useSource,
    generation_key: generation_key || `item-${idx}-${view_role}`,
    view_index: idx,
    secure_url: finalUrl,
    data: {
      image: { url: finalUrl },
      url: finalUrl,
      display_url: finalUrl,
    },
  },
};
