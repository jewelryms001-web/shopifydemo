// n8n Code node: "Prepare side retry"
// Mode: Run once for all items — true branch of "Side needs retry?".
// The retry edits the competitor photo again. It does not edit the front mannequin file.

const jobs = $('Build mannequin view jobs').all();
const side = jobs.find((item) => String(item.json?.view_role || '').toLowerCase() === 'side');
if (!side?.binary || !Object.keys(side.binary).length) {
  throw new Error('Prepare side retry: competitor photo for the side job is missing.');
}
const binKey = side.binary.data ? 'data' : Object.keys(side.binary)[0];
const buffer = await this.helpers.getBinaryDataBuffer(0, binKey, [side]);
const prepared = await this.helpers.prepareBinaryData(buffer, 'side-retry-source.png', 'image/png');
const prompt = String(
  side.json?.side_retry_prompt ||
    'SIDE VIEW RETRY. Edit the attached competitor photo into a strict 90-degree side profile. Exactly one sleeve. The chest must not face the camera. A front view is a failed edit.',
);

return [
  {
    json: {
      ...side.json,
      view_role: 'side',
      prompt,
      side_attempt: 1,
      use_source_photo: false,
    },
    binary: { data: prepared },
  },
];
