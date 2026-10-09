// n8n Code node: "Pick side for angle check"
// Mode: Run once for all items — after Stamp view binary name.
// Sends only the side picture to the angle check. Front and material stay on Stamp.

const stamped = $('Stamp view binary name').all();
const sideIndex = stamped.findIndex(
  (item) => String(item.json?.view_role || '').toLowerCase() === 'side',
);
if (sideIndex < 0) {
  throw new Error('Pick side for angle check: Stamp has no side item.');
}
const side = stamped[sideIndex];
if (!side.binary || !Object.keys(side.binary).length) {
  throw new Error('Pick side for angle check: side item has no binary.');
}
const binKey = side.binary.data ? 'data' : Object.keys(side.binary)[0];
const buffer = await this.helpers.getBinaryDataBuffer(0, binKey, [side]);
const prepared = await this.helpers.prepareBinaryData(buffer, 'side-angle-check.png', 'image/png');

return [
  {
    json: {
      view_role: 'side',
      generation_key: side.json?.generation_key || 'side',
    },
    binary: { data: prepared },
  },
];
