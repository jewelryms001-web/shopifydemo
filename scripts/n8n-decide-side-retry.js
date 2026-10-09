// n8n Code node: "Decide side retry"
// Mode: Run once for all items — after Check side angle.
// angle "side" keeps the picture. Anything else retries once from the competitor photo.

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

const raw = visionText($input.first()?.json);
const angle = sideAngle(raw);

return [
  {
    json: {
      side_angle: angle,
      side_retry: angle !== 'side',
    },
  },
];
