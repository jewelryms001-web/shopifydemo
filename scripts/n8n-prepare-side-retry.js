// n8n Code node: "Prepare side retry"
// Mode: Run once for all items — true branch of "Side needs retry?".
// The retry edits the competitor photo again. It does not edit the front mannequin file.
// Do NOT use getBinaryDataBuffer on $('Build mannequin view jobs') items — cross-node reads fail on n8n Cloud (WrappedExecutionError {}).

function binaryRefFromItem(item) {
  if (!item?.binary || !Object.keys(item.binary).length) return null;
  const binKey = item.binary.data ? 'data' : Object.keys(item.binary)[0];
  const ref = item.binary[binKey];
  if (!ref) return null;
  return { data: { ...ref } };
}

function competitorBinary() {
  for (const name of ['Download image for vision', 'Download image']) {
    try {
      const b = binaryRefFromItem($(name).first());
      if (b) return b;
    } catch {
      /* node did not run in this execution */
    }
  }
  return null;
}

const jobs = $('Build mannequin view jobs').all();
const sideMeta = jobs.find(
  (item) => String(item.json?.view_role || '').toLowerCase() === 'side',
);
if (!sideMeta?.json) {
  throw new Error('Prepare side retry: side job metadata missing from Build mannequin view jobs.');
}

let binary = competitorBinary();
if (!binary) {
  binary = binaryRefFromItem(sideMeta);
}
if (!binary) {
  throw new Error(
    'Prepare side retry: competitor photo binary missing. Download image for vision must run before mannequin views.',
  );
}

const prompt = String(
  sideMeta.json?.side_retry_prompt ||
    'SIDE VIEW RETRY. Edit the attached competitor photo into a strict 90-degree side profile. Exactly one sleeve. The chest must not face the camera. A front view is a failed edit.',
);

return [
  {
    json: {
      ...sideMeta.json,
      view_role: 'side',
      prompt,
      side_attempt: 1,
      use_source_photo: false,
    },
    binary,
  },
];
