// n8n Code node: "Release stamped views"
// Mode: Run once for all items — false branch of "Side needs retry?".
// The first side picture is a real profile. Upload the three stamped files.

const stamped = $('Stamp view binary name').all();
const out = [];
for (const item of stamped) {
  if (!item.binary || !Object.keys(item.binary).length) {
    throw new Error(
      `Release stamped views: missing binary for ${item.json?.view_role || 'view'}.`,
    );
  }
  const binKey = item.binary.data ? 'data' : Object.keys(item.binary)[0];
  const buffer = await this.helpers.getBinaryDataBuffer(0, binKey, [item]);
  const role = String(item.json?.view_role || 'view');
  const prepared = await this.helpers.prepareBinaryData(buffer, `mannequin-${role}.png`, 'image/png');
  out.push({
    json: { ...item.json, view_role: role },
    binary: { data: prepared },
  });
}
return out;
