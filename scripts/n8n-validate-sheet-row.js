// Injected into n8n Validate sheet row node
const rows = $input.all().map((i) => i.json);

const passthrough = rows.length === 1 && rows[0]._workflow_status;
if (
  passthrough &&
  ['nothing_to_process', 'portal_row_not_found'].includes(String(rows[0]._workflow_status))
) {
  return [{ json: rows[0] }];
}

function rowNum(row) {
  const n = row.row_number ?? row.__rowNumber ?? row.__row;
  const num = Number(n);
  return Number.isFinite(num) ? num : 999999;
}

rows.sort((a, b) => rowNum(a) - rowNum(b));

const batchGoOnly = rows.some((r) => r._batch_go_only === true);

function isExplicitBatchQueue(row) {
  const batch = String(row['Batch run'] || '').trim().toUpperCase();
  return batch === 'GO' || batch === 'RETRY';
}

function isRowDone(row) {
  const batch = String(row['Batch run'] || '').trim().toUpperCase();
  if (batch === 'DONE' || batch === 'SKIP') return true;

  const shopifyUrl = String(row['Shopify Product URL'] || '').trim();
  if (shopifyUrl) return true;
  const status = String(row['Status'] || '').trim().toUpperCase();
  if (['LIVE_DRAFT', 'PUBLISHED'].includes(status)) return true;

  // GO / RETRY = operator wants this row even if QA already passed (e.g. ImgBB failed after PASS).
  if (isExplicitBatchQueue(row)) return false;

  const qa = String(row['QA Status'] || '').trim().toUpperCase();
  const score = Number(row['AI Score'] || 0);
  if ((qa === 'PASS' || qa === 'PASS_NO_IMAGE') && score >= 90) return true;
  return false;
}

function getPrice(row) {
  const p = row['Price'] ?? row['Variant Price'] ?? null;
  if (p === null || p === undefined || String(p).trim() === '') return null;
  return p;
}


function isDirectImageUrl(url) {
  const u = String(url || '').trim().replace(/&amp;/g, '&');
  if (!u.startsWith('http')) return false;
  if (/\.html(?:\?|$|#)/i.test(u)) return false;
  if (/\.(jpe?g|png|webp|gif|avif)(\?|$|#)/i.test(u)) return true;
  if (/\/catalog\/product\//i.test(u)) return true;
  if (/\/wp-content\/uploads\//i.test(u)) return true;
  if (/\/media\/catalog\/product\//i.test(u)) return true;
  if (/\/cdn\/shop\//i.test(u)) return true;
  if (/\/is\/image\//i.test(u)) return true;
  if (/images\.(lululemon|scene7)\./i.test(u)) return true;
  if (/scene7\.com/i.test(u)) return true;
  if (/media\.mango\.com/i.test(u)) return true;
  if (/media\.mango\.com/i.test(u)) return true;
  if (/media\.mango\.com/i.test(u)) return true;
  if (/media\.mango\.com/i.test(u)) return true;
  if (/media\.mango\.com/i.test(u)) return true;
  if (/media\.mango\.com/i.test(u)) return true;
  if (/media\.mango\.com/i.test(u)) return true;
  if (/[?&](?:wid|width|hei|height|fmt|format)=/i.test(u) && /\/(?:is\/image|images?)\//i.test(u)) return true;
  return false;
}

function coalesceFirstProductUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const re = /https?:\/\//gi;
  const hits = [...s.matchAll(re)];
  if (hits.length > 1 && hits[1].index != null) {
    return s.slice(0, hits[1].index).trim();
  }
  return s;
}

function getProductUrl(row) {
  let url = coalesceFirstProductUrl(row['Product URL'] || row['Source URL'] || '');
  if (!url || url === 'Product URL') return '';
  if (!/^https?:\/\//i.test(url)) return '';
  return url;
}

function categoryCode(category) {
  const raw = String(category || '').trim();
  if (!raw) return 'GEN';
  const words = raw.split(/[\s>|/,\-–]+/).map((w) => w.replace(/[^a-zA-Z]/g, '')).filter((w) => w.length > 0);
  if (words.length === 0) return 'GEN';
  if (words.length >= 2) {
    const code = (words[0].slice(0, 2) + words[words.length - 1].slice(0, 2)).toUpperCase();
    return code || 'GEN';
  }
  return words[0].slice(0, 4).toUpperCase() || 'GEN';
}

function randomSkuSuffix(length = 6) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < length; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}


function isInternalSku(value) {
  const s = String(value || '').trim().toUpperCase();
  return /^[A-Z0-9]{2,4}-[A-Z0-9]{6}$/.test(s);
}

function resolveInternalSku(existing, category) {
  const s = String(existing || '').trim().toUpperCase();
  if (isInternalSku(s)) return s;
  return generateSku(category);
}

function generateSku(category) {
  const prefix = categoryCode(category).slice(0, 4);
  return `${prefix}-${randomSkuSuffix(6)}`;
}

function needsScrape(row, productUrl) {
  if (!productUrl) return false;
  const status = String(row['Scrape Status'] || '').trim().toUpperCase();
  const qa = String(row['QA Status'] || '').trim().toUpperCase();
  const method = String(row['Scrape method'] || '').trim().toLowerCase();
  const lastUrl = String(row['Source Product URL'] || '').trim();

  // Always re-scrape failed / blocked / partial rows
  const retryStatuses = [
    'NEEDS_BROWSER', 'SCRAPED_NO_IMAGE', 'SCRAPED_PARTIAL', 'BLOCKED', 'BLOCKED_NO_IMAGE',
  ];
  if (retryStatuses.some((s) => status.includes(s) || qa.includes(s))) return true;
  if (method === 'blocked' || method === 'http') {
    const host = productUrl.replace(/^https?:\/\//, '').split('/')[0].replace(/^www\./, '').toLowerCase();
    const browserSites = [
      'macys.com', 'mango.com', 'express.com', 'nordstrom.com', 'zara.com',
      'hm.com', 'asos.com', 'uniqlo.com', 'gap.com', 'oldnavy.com',
      'lululemon.com', 'calvinklein.us', 'calvinklein.com', 'tommy.com',
      'abercrombie.com', 'ralphlauren.com',
    ];
    if (browserSites.some((d) => host === d || host.endsWith('.' + d))) return true;
  }

  if (status !== 'SCRAPED') return true;
  if (lastUrl && lastUrl !== productUrl) return true;

  const imageUrl = String(row['Product image URL'] || row.validated_image_url || '').trim();
  const title = String(row['Title'] || '').trim();
  if (!isDirectImageUrl(imageUrl) || !title) return true;
  return false;
}

function normalizeRow(item) {
  const productUrl = getProductUrl(item);
  let category = String(item['Product category'] || item['Type'] || '').trim();
  if (category.startsWith('#') || /error/i.test(category)) category = '';
  let sku = resolveInternalSku(item['SKU'] || item['Variant SKU'], category);
  const imageUrl = String(item['Product image URL'] || item['Image Src'] || item['Image URL'] || '').trim();
  const rawInfo = String(item['Description'] || item['Title'] || '').trim();
  const vendor = item['Vendor'] || item['Brand'] || '';
  const price = getPrice(item);
  const rowNumber = item.row_number ?? item.__rowNumber ?? item.__row ?? null;
  return {
    sku, productUrl, imageUrl, rawInfo, category, vendor, price, rowNumber, item,
    needsScrape: needsScrape(item, productUrl),
  };
}

let chosen = null;
const skipped = [];

const candidates = batchGoOnly
  ? rows.filter((r) => /^go$/i.test(String(r['Batch run'] || '').trim()))
  : rows;

for (const raw of candidates) {
  if (isRowDone(raw)) {
    skipped.push({
      sku: raw['SKU'] || '',
      row_number: raw.row_number,
      reason: 'already done (Shopify URL, PASS≥90, or Batch run DONE/SKIP)',
    });
    continue;
  }
  const r = normalizeRow(raw);
  const hasUrl = !!r.productUrl;
  const hasManual = r.imageUrl && r.rawInfo && r.price !== null && r.sku;

  if (!hasUrl && !hasManual) {
    skipped.push({ sku: r.sku || '(no sku)', reason: 'no Product URL and incomplete manual row' });
    continue;
  }

  if (hasUrl && r.needsScrape) {
    chosen = { ...r, mode: 'scrape' };
    break;
  }

  if (!r.imageUrl || !r.rawInfo) {
    skipped.push({ sku: r.sku, reason: 'missing image or description after scrape' });
    continue;
  }
  if (r.price === null && !hasUrl) {
    skipped.push({ sku: r.sku, reason: 'no Price' });
    continue;
  }

  chosen = { ...r, mode: hasUrl ? 'url_pipeline' : 'manual' };
  break;
}

if (!chosen) {
  return [{
    json: {
      _workflow_status: 'nothing_to_process',
      _message: 'No row to run. Add a Product URL (or Batch run=GO for schedule), or complete a manual row.',
      _skipped_rows: skipped,
      _rows_checked: rows.length,
    },
  }];
}

const runId = `${Date.now()}-${chosen.sku}`;

return [{
  json: {
    ...chosen.item,
    row_number: chosen.rowNumber,
    processing_sku: chosen.sku,
    validated_sku: chosen.sku,
    source_product_url: chosen.productUrl,
    scrape_mode: chosen.mode,
    validated_image_url: chosen.imageUrl,
    validated_raw_info: chosen.rawInfo,
    validated_category: chosen.category,
    validated_vendor: chosen.vendor,
    validated_inventory: chosen.item['Inventory quantity'] || chosen.item['Variant Inventory Qty'] || chosen.item['Inventory Qty'] || null,
    validated_price: getPrice(chosen.item),
    needs_scrape: chosen.mode === 'scrape',
    _run_id: runId,
    _skipped_rows: skipped,
  },
}];