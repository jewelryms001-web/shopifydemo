// n8n Code node: "Stamp view binary name"
// Mode: Run once for each item — after Join mannequin views.
// OpenAI drops Build json. Material (use_source_photo) still has view_role.
// Join appends source photo first, then front, then side — do not use raw index for those.
// In this mode use $input.item only. Do not call the input-all helper (n8n 2.42 rejects it).
// Read bytes with getBinaryDataBuffer($itemIndex).

const crypto = require('crypto');

const idx = typeof $itemIndex === 'number' ? $itemIndex : 0;

function buildJobs() {
  try {
    return $('Build mannequin view jobs').all().map((item) => item.json || {});
  } catch {
    return [];
  }
}

function buildMetaForItem(json) {
  const jobs = buildJobs();
  const incoming = String(json.view_role || '').trim().toLowerCase();
  if (incoming) {
    return (
      jobs.find((job) => String(job.view_role || '').trim().toLowerCase() === incoming) ||
      {}
    );
  }
  let prev = '';
  try {
    prev = String($prevNode?.name || '');
  } catch {
    prev = '';
  }
  if (prev === 'Generate mannequin view') return jobs[idx] || {};
  const sourceCount = jobs.filter((job) => job.use_source_photo).length;
  const generateJobs = jobs.filter((job) => !job.use_source_photo);
  return generateJobs[idx - sourceCount] || jobs[idx] || {};
}

const buildMeta = buildMetaForItem($json);

const role = String($json.view_role || buildMeta.view_role || 'view')
  .trim()
  .toLowerCase()
  .replace(/[^\w-]+/g, '-');
const key = String(
  $json.generation_key || buildMeta.generation_key || `${role}-${idx}`,
).slice(0, 80);

const item = $input.item;

if (!item?.binary || !Object.keys(item.binary).length) {
  const url = String($json.url || $json.image_url || $json.data?.[0]?.url || '').trim();
  if (url) {
    return {
      json: {
        ...buildMeta,
        ...$json,
        openai_image_url: url,
        view_role: role,
        generation_key: key,
        view_index: idx,
      },
    };
  }
  throw new Error(`Generate mannequin view (${role}): no binary and no image URL on output`);
}

const binKey = item.binary.data ? 'data' : Object.keys(item.binary)[0];

async function readBuffer() {
  const tries = [];
  if (typeof $itemIndex === 'number') tries.push($itemIndex);
  if (!tries.includes(0)) tries.push(0);
  let lastErr;
  for (const i of tries) {
    try {
      const buf = await this.helpers.getBinaryDataBuffer(i, binKey);
      if (buf?.length) return buf;
    } catch (err) {
      lastErr = err;
    }
  }
  if (lastErr) throw lastErr;
  throw new Error(`Stamp view binary (${role}): empty image buffer`);
}

const buffer = await readBuffer.call(this);
const image_sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
const mime =
  buffer[0] === 0xff && buffer[1] === 0xd8 ? 'image/jpeg' : 'image/png';
const fileName = `mannequin-${role}-${key}.png`;

let binaryOut;
try {
  const prepared = await this.helpers.prepareBinaryData(buffer, fileName, mime);
  binaryOut = { data: prepared };
} catch {
  const meta = { ...item.binary[binKey] };
  meta.fileName = fileName;
  meta.fileExtension = 'png';
  meta.mimeType = meta.mimeType || mime;
  binaryOut = { [binKey]: meta };
}

return {
  json: {
    ...buildMeta,
    ...$json,
    view_role: role,
    generation_key: key,
    view_index: idx,
    image_sha256,
    binary_item_index: idx,
  },
  binary: binaryOut,
};
