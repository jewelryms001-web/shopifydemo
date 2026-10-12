// n8n Code node: "Pick side for angle check"
// Mode: Run once for all items — after Stamp view binary name.
// Sends only the side picture to the angle check. Front and material stay on Stamp.
// Pass binary by reference — do not getBinaryDataBuffer across paired items (n8n Cloud fails).

function binaryRefFromItem(item) {
  if (!item?.binary || !Object.keys(item.binary).length) return null;
  const binKey = item.binary.data ? 'data' : Object.keys(item.binary)[0];
  const ref = item.binary[binKey];
  if (!ref) return null;
  return { data: { ...ref } };
}

const stamped = $('Stamp view binary name').all();
const side = stamped.find(
  (item) => String(item.json?.view_role || '').toLowerCase() === 'side',
);
if (!side) {
  throw new Error('Pick side for angle check: Stamp has no side item.');
}
const binary = binaryRefFromItem(side);
if (!binary) {
  throw new Error('Pick side for angle check: side item has no binary.');
}

return [
  {
    json: {
      view_role: 'side',
      generation_key: side.json?.generation_key || 'side',
    },
    binary,
  },
];
