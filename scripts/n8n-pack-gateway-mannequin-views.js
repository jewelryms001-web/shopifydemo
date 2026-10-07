// n8n Code node: "Pack gateway mannequin views"
// Mode: Run once for all items — after "Upload AI view to ImgBB" (3 items in, 1 item out).

function urlFrom(item) {
  const j = item.json || {};
  return String(
    j.data?.display_url ||
      j.data?.url ||
      j.data?.image?.url ||
      j.display_url ||
      j.url ||
      j.openai_image_url ||
      '',
  ).trim();
}

function roleFrom(item) {
  return String(item.json?.view_role || '').trim().toLowerCase();
}

const uploads = $input.all();
if (uploads.length < 3) {
  throw new Error(
    `Pack gateway mannequin views: expected 3 ImgBB uploads, got ${uploads.length}. ` +
      'Check OpenAI node mode is "Run once for each item" and Build node outputs 3 items.',
  );
}

const byRole = {};
for (const item of uploads) {
  const role = roleFrom(item);
  const url = urlFrom(item);
  if (!role) throw new Error('Upload item missing view_role — wire Build → OpenAI → Stamp → ImgBB');
  if (!url) throw new Error(`Upload item missing URL for view_role=${role}`);
  if (byRole[role]) {
    throw new Error(`Duplicate view_role=${role} in upload batch`);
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
