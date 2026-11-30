// n8n Code node: "Release stamped views"
// Mode: Run once for all items — false branch of "Side needs retry?".
// The first side picture is a real profile. Upload the three stamped files.
// Pass binary by reference — do not getBinaryDataBuffer across Stamp items (n8n Cloud fails).

function binaryRefFromItem(item) {
  if (!item?.binary || !Object.keys(item.binary).length) return null;
  const binKey = item.binary.data ? 'data' : Object.keys(item.binary)[0];
  const ref = item.binary[binKey];
  if (!ref) return null;
  return { data: { ...ref } };
}

const stamped = $('Stamp view binary name').all();
const out = [];
for (const item of stamped) {
  const role = String(item.json?.view_role || 'view');
  const binary = binaryRefFromItem(item);
  if (!binary) {
    throw new Error(`Release stamped views: missing binary for ${role}.`);
  }
  out.push({
    json: { ...item.json, view_role: role },
    binary,
  });
}
return out;
