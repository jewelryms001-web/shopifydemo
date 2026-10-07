// n8n Code node: "Stamp view binary name"
// Mode: Run once for each item — after OpenAI Generate Image.
// OpenAI often drops Build json — recover view_role by $itemIndex from Build node.

const idx = typeof $itemIndex === 'number' ? $itemIndex : 0;
let buildMeta = {};
try {
  buildMeta = $('Build mannequin view jobs').all()[idx]?.json || {};
} catch {
  buildMeta = {};
}

const role = String($json.view_role || buildMeta.view_role || 'view')
  .trim()
  .toLowerCase()
  .replace(/[^\w-]+/g, '-');
const key = String(
  $json.generation_key || buildMeta.generation_key || `${role}-${idx}`,
).slice(0, 80);

const item = $input.item;

if (!item.binary || !Object.keys(item.binary).length) {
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
const meta = { ...item.binary[binKey] };
meta.fileName = `mannequin-${role}-${key}.png`;
meta.fileExtension = 'png';
meta.mimeType = meta.mimeType || 'image/png';

return {
  json: {
    ...buildMeta,
    ...$json,
    view_role: role,
    generation_key: key,
    view_index: idx,
  },
  binary: {
    [binKey]: meta,
  },
};
