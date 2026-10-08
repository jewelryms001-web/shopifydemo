// Injected into n8n "Prepare Shopify image upload" code node.
// n8n UI: Mode MUST be "Run once for each item" (one attachment per front/back/material).

function inputRow() {
  const fromItem = $input.item?.json;
  if (fromItem && typeof fromItem === 'object' && !Array.isArray(fromItem)) return fromItem;
  if (typeof $json === 'object' && $json !== null && !Array.isArray($json)) return $json;
  return {};
}
const row = inputRow();
const productId = row.product_id || $('Create a product').first().json.id;
const imageSrc = String(row.image_src || row.image_url || '').trim();
const role = String(row.image_role || 'front').replace(/[^\w-]+/g, '-');

if (row.upload_via_src && imageSrc.startsWith('http')) {
  return {
    json: {
      product_id: productId,
      upload_via_src: true,
      image_src: imageSrc,
      image_role: row.image_role || 'front',
      image_index: row.image_index ?? 0,
      filename: `product-${role}.png`,
      // Single shape for HTTP node — avoid ternary in JSON Body (n8n 2.42 validates JSON literally).
      shopify_image_payload: { src: imageSrc },
    },
  };
}

const item = $input.item;
if (!item?.binary?.data) {
  throw new Error(`No image binary from Download. URL: ${imageSrc}`);
}

const bufferIndex = typeof $itemIndex === 'number' ? $itemIndex : 0;
let buffer;
try {
  buffer = await this.helpers.getBinaryDataBuffer(bufferIndex, 'data');
} catch {
  buffer = await this.helpers.getBinaryDataBuffer(0, 'data');
}

function detectImageExt(buf) {
  if (!buf?.length) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50) return 'png';
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'jpg';
  if (buf[0] === 0x47 && buf[1] === 0x49) return 'gif';
  if (buf.length > 12 && buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return 'webp';
  return null;
}

const ext = detectImageExt(buffer);
if (!ext) {
  throw new Error(`Downloaded file is not a valid image from ${imageSrc}`);
}

const binaryMeta = item.binary.data;
const filename =
  binaryMeta.fileName ||
  (binaryMeta.fileExtension ? `product-${role}.${binaryMeta.fileExtension}` : `product-${role}.${ext}`);

return {
  json: {
    product_id: productId,
    upload_via_src: false,
    attachment: buffer.toString('base64'),
    filename,
    image_src: imageSrc,
    image_role: row.image_role || 'front',
    image_index: row.image_index ?? 0,
    bytes: buffer.length,
    shopify_image_payload: {
      attachment: buffer.toString('base64'),
      filename,
    },
  },
};
