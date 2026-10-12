// n8n Code node: "Normalize side retry"
// Mode: Run once for each item — after Retry side view.
// Puts the retried picture on binary.data so Apply side result can pass it through.
// Pass binary by reference — avoid getBinaryDataBuffer on n8n Cloud 2.42 when possible.

function binaryRefFromItem(item) {
  if (!item?.binary || !Object.keys(item.binary).length) return null;
  const binKey = item.binary.data ? 'data' : Object.keys(item.binary)[0];
  const ref = item.binary[binKey];
  if (!ref) return null;
  return { data: { ...ref } };
}

const item = $input.item;
const binary = binaryRefFromItem(item);
if (!binary) {
  throw new Error('Normalize side retry: Retry side view returned no image.');
}

return {
  json: {
    view_role: 'side',
    side_attempt: 1,
  },
  binary,
};
