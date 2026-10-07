// n8n Code node: "Stamp view binary name"
// Mode: Run once for each item — after OpenAI Generate Image.
// Ensures ImgBB / Shopify steps see distinct filenames per view (avoids "same file 3x" bugs).

const item = $input.item;
const role = String($json.view_role || 'view').replace(/[^\w-]+/g, '-');
const key = String($json.generation_key || `${role}-${$itemIndex}`);

if (!item.binary || !Object.keys(item.binary).length) {
  const url = String($json.url || $json.image_url || $json.data?.[0]?.url || '').trim();
  if (url) {
    return {
      json: {
        ...$json,
        openai_image_url: url,
        view_role: role,
        generation_key: key,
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
    ...$json,
    view_role: role,
    generation_key: key,
  },
  binary: {
    [binKey]: meta,
  },
};
