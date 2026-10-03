// Injected into n8n "Prepare Shopify image upload" code node.
// n8n UI: Mode MUST be "Run once for each item" (one attachment per front/back/material).

const row = $input.first()?.json || {};
const productId = row.product_id || $('Create a product').first().json.id;
const imageSrc =
  row.image_src || row.image_url || row.image_src || '';

const sourceItems = $input.all();
if (!sourceItems[0]?.binary?.data) {
  throw new Error(`No image binary from Download. URL: ${imageSrc}`);
}

const buffer = await this.helpers.getBinaryDataBuffer(0, 'data', sourceItems);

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

const role = String(row.image_role || 'front').replace(/[^\w-]+/g, '-');
const binaryMeta = sourceItems[0].binary.data;
const filename =
  binaryMeta.fileName ||
  (binaryMeta.fileExtension ? `product-${role}.${binaryMeta.fileExtension}` : `product-${role}.${ext}`);

return [{
  json: {
    product_id: productId,
    attachment: buffer.toString('base64'),
    filename,
    image_src: imageSrc,
    image_role: row.image_role || 'front',
    image_index: row.image_index ?? 0,
    bytes: buffer.length,
  },
}];
