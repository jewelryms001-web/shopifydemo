// n8n Code node: "Normalize side retry"
// Mode: Run once for each item — after Retry side view.
// Puts the retried picture on binary.data so the angle check can read it.

const item = $input.item;
if (!item?.binary || !Object.keys(item.binary).length) {
  throw new Error('Normalize side retry: Retry side view returned no image.');
}
const binKey = item.binary.data ? 'data' : Object.keys(item.binary)[0];
const idx = typeof $itemIndex === 'number' ? $itemIndex : 0;
const buffer = await this.helpers.getBinaryDataBuffer(idx, binKey);
const prepared = await this.helpers.prepareBinaryData(buffer, 'side-retry.png', 'image/png');

return {
  json: {
    view_role: 'side',
    side_attempt: 1,
  },
  binary: { data: prepared },
};
