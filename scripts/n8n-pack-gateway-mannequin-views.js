// n8n Code node: "Pack gateway mannequin views"
// Mode: Run once for all items — after "Upload AI view to Cloudinary" (3 items in, 1 item out).
// view_role is recovered from Build/Stamp or item index.

const ROLE_ORDER = ['front', 'side', 'material'];

function urlFrom(item) {
  const j = item.json || {};
  return String(
    j.secure_url ||
      j.data?.display_url ||
      j.data?.url ||
      j.data?.image?.url ||
      j.display_url ||
      j.url ||
      j.openai_image_url ||
      '',
  ).trim();
}

function roleFromTitle(title) {
  const t = String(title || '').toLowerCase();
  for (const role of ROLE_ORDER) {
    if (t.includes(`mannequin-${role}`) || t.includes(`-${role}-`)) return role;
  }
  return '';
}

function buildJobs() {
  try {
    return $('Build mannequin view jobs').all().map((i) => i.json || {});
  } catch {
    return [];
  }
}

function stampItems() {
  try {
    return $('Stamp view binary name').all().map((i) => i.json || {});
  } catch {
    return [];
  }
}

function roleFrom(item, index) {
  const j = item.json || {};
  const direct = String(j.view_role || '').trim().toLowerCase();
  if (direct) return direct;

  const fromTitle = roleFromTitle(j.data?.title || j.title);
  if (fromTitle) return fromTitle;

  const build = buildJobs();
  if (build[index]?.view_role) {
    return String(build[index].view_role).trim().toLowerCase();
  }

  const stamped = stampItems();
  if (stamped[index]?.view_role) {
    return String(stamped[index].view_role).trim().toLowerCase();
  }

  const key = String(j.generation_key || stamped[index]?.generation_key || build[index]?.generation_key || '');
  for (const role of ROLE_ORDER) {
    if (key.includes(`-${role}-`) || key.endsWith(`-${role}`)) return role;
  }

  if (index >= 0 && index < ROLE_ORDER.length) return ROLE_ORDER[index];
  return '';
}

const uploads = $input.all();
if (uploads.length < 3) {
  throw new Error(
    `Pack gateway mannequin views: expected 3 ImgBB uploads, got ${uploads.length}. ` +
      'Check OpenAI node mode is "Run once for each item" and Build node outputs 3 items.',
  );
}

const byRole = {};
const hashByRole = {};
for (let index = 0; index < uploads.length; index++) {
  const item = uploads[index];
  const role = roleFrom(item, index);
  const url = urlFrom(item);
  const hash = String(item.json?.image_sha256 || '').trim();
  if (!role) {
    throw new Error(
      `Upload item #${index} missing view_role. ` +
        'Expected Build order front/side/material. Re-import workflow Pack script from repo.',
    );
  }
  if (!url) throw new Error(`Upload item missing URL for view_role=${role}`);
  if (byRole[role]) {
    throw new Error(`Duplicate view_role=${role} in upload batch`);
  }
  if (hash) {
    const same = Object.entries(hashByRole).find(([, h]) => h === hash);
    if (same) {
      throw new Error(
        `Pack gateway mannequin views: ${role} image bytes match ${same[0]}. ` +
          'Cloudinary URLs differ, but the file is the same photo (front uploaded three times). ' +
          'Re-paste Stamp view binary name and Upload AI view to Cloudinary from the repo.',
      );
    }
    hashByRole[role] = hash;
  }
  byRole[role] = url;
}

const required = ['front', 'side', 'material'];
for (const role of required) {
  if (!byRole[role]) {
    throw new Error(`Missing upload for view_role=${role}. Got: ${Object.keys(byRole).join(', ')}`);
  }
}

const urls = required.map((r) => byRole[r]);
const unique = new Set(urls);
if (unique.size !== 3) {
  throw new Error(
    'Three views must have three different URLs. Same URL was reused (front copied to side/material). ' +
      `URLs: ${urls.join(' | ')}`,
  );
}

const frontUrl = byRole.front;
const sideUrl = byRole.side;
const materialUrl = byRole.material;

return [
  {
    json: {
      reused_photoroom: true,
      portal_ai_views: true,
      gateway_mannequin_views: true,
      data: {
        image: { url: frontUrl },
        url: frontUrl,
        display_url: frontUrl,
      },
      frontUrl,
      backUrl: sideUrl,
      sideUrl,
      materialUrl,
      product_image_urls: [
        { role: 'front', url: frontUrl },
        { role: 'side', url: sideUrl },
        { role: 'material', url: materialUrl },
      ],
      image_views_status: 'READY',
    },
  },
];
