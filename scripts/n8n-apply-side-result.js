// n8n Code node: "Apply side result"
// Mode: Run once for all items — after Check retried side angle.
// A real side profile replaces the first side file.
// A second front is dropped. Generated Back URL stays empty. The front URL is not copied there.
// Pass binary by reference — do not getBinaryDataBuffer on Stamp / Normalize items (n8n Cloud 2.42 fails).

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

function binaryRefFromItem(item) {
  if (!item?.binary || !Object.keys(item.binary).length) return null;
  const binKey = item.binary.data ? 'data' : Object.keys(item.binary)[0];
  const ref = item.binary[binKey];
  if (!ref) return null;
  return { data: { ...ref } };
}

function requireBinary(item, label) {
  const binary = binaryRefFromItem(item);
  if (!binary) {
    throw new Error(`Apply side result: missing binary for ${label}.`);
  }
  return binary;
}

let checkJson = {};
try {
  checkJson = $('Check retried side angle').first().json || {};
} catch {
  checkJson = {};
}

const angle = sideAngle(visionText(checkJson));
const stamped = $('Stamp view binary name').all();
const kept = [];
for (const item of stamped) {
  const role = String(item.json?.view_role || '').toLowerCase();
  if (role === 'side') continue;
  kept.push({
    json: { ...item.json, view_role: role },
    binary: requireBinary(item, role),
  });
}

if (angle === 'side') {
  let retry = null;
  try {
    retry = $('Normalize side retry').first();
  } catch {
    retry = null;
  }
  if (!retry) {
    throw new Error('Apply side result: Normalize side retry did not run but angle check passed as side.');
  }
  const sideJson = stamped.find(
    (item) => String(item.json?.view_role || '').toLowerCase() === 'side',
  );
  kept.push({
    json: {
      ...(sideJson?.json || {}),
      view_role: 'side',
      side_attempt: 1,
      generation_key: `${sideJson?.json?.generation_key || 'side'}-retry`,
    },
    binary: requireBinary(retry, 'side retry'),
  });
}

return kept;
