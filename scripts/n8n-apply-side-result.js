// n8n Code node: "Apply side result"
// Mode: Run once for all items — after Check retried side angle.
// A real side profile replaces the first side file.
// A second front is dropped. Generated Back URL stays empty. The front URL is not copied there.

function visionText(json) {
  return (
    json?.output?.[0]?.content?.[0]?.text ||
    json?.text ||
    json?.message?.content ||
    JSON.stringify(json || {})
  );
}

function sideAngle(raw) {
  const text = String(raw || '');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  let angle = '';
  if (start >= 0 && end > start) {
    try {
      angle = String(JSON.parse(text.slice(start, end + 1)).angle || '').toLowerCase();
    } catch {
      angle = '';
    }
  }
  if (angle === 'side' || angle === 'profile') return 'side';
  if (angle === 'front' || angle === 'back') return 'front';
  const low = text.toLowerCase();
  if (/\bside\b/.test(low) && !/\bfront\b/.test(low)) return 'side';
  return 'front';
}

async function withBinary(item, fileName) {
  if (!item?.binary || !Object.keys(item.binary).length) {
    throw new Error(`Apply side result: missing binary for ${item?.json?.view_role || fileName}.`);
  }
  const binKey = item.binary.data ? 'data' : Object.keys(item.binary)[0];
  const buffer = await this.helpers.getBinaryDataBuffer(0, binKey, [item]);
  const prepared = await this.helpers.prepareBinaryData(buffer, fileName, 'image/png');
  return prepared;
}

const angle = sideAngle(visionText($('Check retried side angle').first().json));
const stamped = $('Stamp view binary name').all();
const kept = [];
for (const item of stamped) {
  const role = String(item.json?.view_role || '').toLowerCase();
  if (role === 'side') continue;
  const prepared = await withBinary.call(this, item, `mannequin-${role}.png`);
  kept.push({
    json: { ...item.json, view_role: role },
    binary: { data: prepared },
  });
}

if (angle === 'side') {
  const retry = $('Normalize side retry').first();
  const prepared = await withBinary.call(this, retry, 'mannequin-side-retry.png');
  const sideJson = stamped.find((item) => String(item.json?.view_role || '').toLowerCase() === 'side');
  kept.push({
    json: {
      ...(sideJson?.json || {}),
      view_role: 'side',
      side_attempt: 1,
      generation_key: `${sideJson?.json?.generation_key || 'side'}-retry`,
    },
    binary: { data: prepared },
  });
}

return kept;
