import { google } from 'googleapis';
import type { AudienceGender } from './audience-gender';
import {
  resolveGeneratedFrontUrl,
  SHEET_COL_GENERATED_IMAGE,
  SHEET_COL_MODEL_FACE_ID,
  SHEET_IMAGE_VIEW_PRESERVE_ON_RETRY,
} from './image-views';
import {
  enrichProductUrl,
  pickLookupWriteColumns,
  resolveVendorFromUrl,
  SHEET_COLUMNS_PRESERVE_ON_RETRY,
  SHEET_COLUMNS_TO_CLEAR,
} from './lookup-enrich';
import {
  isSheetRowComplete,
  normalizeProductUrl,
  productUrlsMatch,
} from './sheet-to-product';

function getAuth() {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw) return null;
  try {
    const creds = JSON.parse(raw) as {
      client_email: string;
      private_key: string;
    };
    return new google.auth.JWT({
      email: creds.client_email,
      key: creds.private_key,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
  } catch {
    return null;
  }
}

export function sheetsConfigured() {
  return Boolean(
    process.env.GOOGLE_SHEETS_ID &&
      process.env.GOOGLE_SERVICE_ACCOUNT_JSON &&
      process.env.GOOGLE_SHEETS_RANGE,
  );
}

function sheetsClient() {
  const auth = getAuth();
  if (!auth) throw new Error('Google Sheets credentials not configured');
  return google.sheets({ version: 'v4', auth });
}

function columnLetter(index: number) {
  let n = index + 1;
  let letters = '';
  while (n > 0) {
    n -= 1;
    letters = String.fromCharCode(65 + (n % 26)) + letters;
    n = Math.floor(n / 26);
  }
  return letters;
}

function columnIndex(letters: string) {
  let n = 0;
  for (const ch of letters.toUpperCase()) {
    if (ch < 'A' || ch > 'Z') return -1;
    n = n * 26 + (ch.charCodeAt(0) - 64);
  }
  return n;
}

/**
 * Image-view columns pushed Batch run / Shopify Image URL / Shopify Product URL
 * past BF (they now end at BJ). A range of A:BF hides Batch run = DONE, so the
 * portal poll never finishes. Always read through at least ZZ.
 */
export const SHEET_READ_MIN_END_COL = 'ZZ';

export function sheetReadRange(configured: string) {
  const raw = configured.trim();
  const match = /^(.*!)([A-Za-z]+):([A-Za-z]+)$/.exec(raw);
  if (!match) return raw;
  const end = match[3].toUpperCase();
  const wide =
    columnIndex(end) < columnIndex(SHEET_READ_MIN_END_COL)
      ? SHEET_READ_MIN_END_COL
      : end;
  return `${match[1]}${match[2].toUpperCase()}:${wide}`;
}

type SheetGrid = {
  headers: string[];
  values: string[][];
  tab: string;
};

const SHEET_GRID_CACHE_MS = 2500;
let sheetGridCache: { grid: SheetGrid; fetchedAt: number } | null = null;

export function invalidateSheetGridCache() {
  sheetGridCache = null;
}

async function loadSheetGrid(): Promise<SheetGrid | null> {
  if (!sheetsConfigured()) return null;
  const range = sheetReadRange(process.env.GOOGLE_SHEETS_RANGE!);
  const tab = range.split('!')[0] || 'Master_Sheetv1';
  const sheets = sheetsClient();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: process.env.GOOGLE_SHEETS_ID!,
    range,
    valueRenderOption: 'UNFORMATTED_VALUE',
  });
  const values = (res.data.values || []).map((row) =>
    row.map((c) => String(c ?? '')),
  );
  if (values.length === 0) return null;
  const headers = values[0].map((h) => h.trim());
  return { headers, values, tab };
}

async function getCachedSheetGrid(): Promise<SheetGrid | null> {
  const now = Date.now();
  if (
    sheetGridCache &&
    now - sheetGridCache.fetchedAt < SHEET_GRID_CACHE_MS
  ) {
    return sheetGridCache.grid;
  }
  const grid = await loadSheetGrid();
  if (grid) sheetGridCache = { grid, fetchedAt: now };
  return grid;
}

function rowFromGridValues(
  headers: string[],
  rowArr: string[],
): Record<string, string> {
  const row: Record<string, string> = {};
  headers.forEach((h, j) => {
    row[h] = String(rowArr[j] ?? '').trim();
  });
  return row;
}

function findRowInGrid(
  grid: SheetGrid,
  productUrl: string,
): Record<string, string> | null {
  const urlIdx = grid.headers.indexOf('Product URL');
  const sourceIdx = grid.headers.indexOf('Source Product URL');
  if (urlIdx < 0) return null;

  for (let i = 1; i < grid.values.length; i++) {
    const rowArr = grid.values[i] || [];
    const rowUrl = String(rowArr[urlIdx] ?? '').trim();
    const sourceUrl =
      sourceIdx >= 0 ? String(rowArr[sourceIdx] ?? '').trim() : '';
    if (!rowUrl && !sourceUrl) continue;
    if (rowUrl && productUrlsMatch(rowUrl, productUrl)) {
      return rowFromGridValues(grid.headers, rowArr);
    }
    if (sourceUrl && productUrlsMatch(sourceUrl, productUrl)) {
      return rowFromGridValues(grid.headers, rowArr);
    }
  }
  return null;
}

function rowIndexForUrl(
  grid: SheetGrid,
  productUrl: string,
): { index: number; isNewSlot: boolean } | null {
  const normalized = normalizeProductUrl(productUrl);
  const urlIdx = grid.headers.indexOf('Product URL');
  if (urlIdx < 0) return null;

  for (let i = 1; i < grid.values.length; i++) {
    const rowUrl = String(grid.values[i]?.[urlIdx] ?? '').trim();
    if (!rowUrl) continue;
    if (normalizeProductUrl(rowUrl) === normalized) {
      return { index: i, isNewSlot: false };
    }
  }

  for (let i = 1; i < grid.values.length; i++) {
    const rowUrl = String(grid.values[i]?.[urlIdx] ?? '').trim();
    if (rowUrl) continue;
    return { index: i, isNewSlot: true };
  }

  return { index: grid.values.length, isNewSlot: true };
}

function buildRowValues(
  headers: string[],
  enrichment: Record<string, string>,
  portalRerun = false,
): string[] {
  const row = headers.map(() => '');
  headers.forEach((h, i) => {
    if (enrichment[h] !== undefined) row[i] = enrichment[h];
  });
  for (const col of SHEET_COLUMNS_TO_CLEAR) {
    const idx = headers.indexOf(col);
    if (idx >= 0) row[idx] = '';
  }
  for (const hintCol of ['Source Title', 'Source Description'] as const) {
    const val = enrichment[hintCol];
    if (!val) continue;
    const idx = headers.indexOf(hintCol);
    if (idx >= 0) row[idx] = val;
  }
  const category =
    enrichment['Product category'] || enrichment.Type || '';
  if (category) {
    const aliasIdx = headers.indexOf('Type (Product category)');
    if (aliasIdx >= 0) row[aliasIdx] = category;
  }
  const urlIdx = headers.indexOf('Product URL');
  if (urlIdx >= 0 && enrichment['Product URL']) {
    row[urlIdx] = enrichment['Product URL'];
  }
  // n8n Validate treats QA PASS≥90 as "done"; RETRY forces a full pipeline re-run from portal.
  if (portalRerun) {
    const batchIdx = headers.indexOf('Batch run');
    if (batchIdx >= 0) row[batchIdx] = 'RETRY';
  }
  // Portal-owned commercial fields. The clear above wipes them so scrape can refill;
  // put the Run values back so n8n does not replace them with competitor stock.
  for (const keep of ['Inventory quantity', 'Price'] as const) {
    const val = String(enrichment[keep] ?? '').trim();
    if (!val) continue;
    const idx = headers.indexOf(keep);
    if (idx >= 0) row[idx] = val;
  }
  return row;
}

async function writeSheetRow(
  tab: string,
  headers: string[],
  rowIndex: number,
  rowValues: string[],
  loadedRowCount: number,
) {
  const sheets = sheetsClient();
  const lastCol = columnLetter(headers.length - 1);
  const rowNum = rowIndex + 1;
  const range = `${tab}!A${rowNum}:${lastCol}${rowNum}`;

  if (rowIndex >= 1 && rowIndex < loadedRowCount) {
    await sheets.spreadsheets.values.update({
      spreadsheetId: process.env.GOOGLE_SHEETS_ID!,
      range,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [rowValues] },
    });
    return;
  }

  await sheets.spreadsheets.values.append({
    spreadsheetId: process.env.GOOGLE_SHEETS_ID!,
    range: `${tab}!A:A`,
    valueInputOption: 'USER_ENTERED',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [rowValues] },
  });
}

async function writeProductUrlCell(
  grid: SheetGrid,
  rowIndex: number,
  productUrl: string,
  loadedRowCount: number,
) {
  const urlIdx = grid.headers.indexOf('Product URL');
  const col = urlIdx >= 0 ? columnLetter(urlIdx) : 'A';
  const rowNum = rowIndex + 1;
  const normalized = normalizeProductUrl(productUrl);
  const sheets = sheetsClient();

  if (rowIndex >= 1 && rowIndex < loadedRowCount) {
    await sheets.spreadsheets.values.update({
      spreadsheetId: process.env.GOOGLE_SHEETS_ID!,
      range: `${grid.tab}!${col}${rowNum}`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [[normalized]] },
    });
    return;
  }
  await sheets.spreadsheets.values.append({
    spreadsheetId: process.env.GOOGLE_SHEETS_ID!,
    range: `${grid.tab}!${col}:${col}`,
    valueInputOption: 'USER_ENTERED',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [[normalized]] },
  });
}

async function writeBatchRetryCell(
  grid: SheetGrid,
  rowIndex: number,
  loadedRowCount: number,
) {
  const batchIdx = grid.headers.indexOf('Batch run');
  if (batchIdx < 0) return;
  const rowNum = rowIndex + 1;
  if (rowIndex < 1 || rowIndex >= loadedRowCount) return;
  const col = columnLetter(batchIdx);
  const sheets = sheetsClient();
  await sheets.spreadsheets.values.update({
    spreadsheetId: process.env.GOOGLE_SHEETS_ID!,
    range: `${grid.tab}!${col}${rowNum}`,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [['RETRY']] },
  });
}

/** Clear scrape/QA/Shopify output cells without touching lookup formula columns. */
function isReusableImgbbUrl(url: string) {
  const u = url.trim();
  return (
    /^https?:\/\//i.test(u) &&
    (/\bibb\.co\b/i.test(u) || /\bimgbb\.com\b/i.test(u))
  );
}

async function clearOutputColumnsOnly(grid: SheetGrid, rowIndex: number) {
  const sheets = sheetsClient();
  const rowNum = rowIndex + 1;
  for (const col of SHEET_COLUMNS_TO_CLEAR) {
    if (col === 'Batch run') continue;
    if ((SHEET_COLUMNS_PRESERVE_ON_RETRY as readonly string[]).includes(col)) continue;
    const idx = grid.headers.indexOf(col);
    if (idx < 0) continue;
    await sheets.spreadsheets.values.update({
      spreadsheetId: process.env.GOOGLE_SHEETS_ID!,
      range: `${grid.tab}!${columnLetter(idx)}${rowNum}`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [['']] },
    });
  }
}

/**
 * On each portal URL: next free row or same URL row.
 * `PORTAL_SHEET_PREP=url-only` — write column A (+ RETRY) only; sheet formulas fill lookups.
 * Default `enrich` — portal writes lookup values (no formulas on that row).
 */
export async function prepareSheetRowForProductUrl(
  productUrl: string,
  opts?: {
    audienceGender?: AudienceGender;
    /** Written to Target audience as-is (used for an explicit Unisex pick). */
    audienceLabel?: string;
    /** Competitor listing text — improves Type/Collection lookup when URL slug is vague. */
    competitorTitle?: string;
    competitorDescription?: string;
    /** Written to Model face ID — portal resolves ImgBB URL at generation time (A2+). */
    modelFaceId?: string;
    /** Stock on every variant (sheet Inventory quantity). Not a total to split. */
    inventoryQuantity?: number;
    /** Sell price on every variant. Omit to leave Price blank (competitor price is the fallback). */
    sellPrice?: string;
    /** Sheet column Force browser: yes → Browserless, no → clear, auto → leave blank (n8n heuristics). */
    forceBrowser?: 'auto' | 'yes' | 'no';
    /** Shopify vendor from portal peek when domain map is empty. */
    pageVendor?: string;
    /** Shopify product_type from portal peek (Dress vs Skirt disambiguation). */
    storeProductType?: string;
  },
) {
  if (!sheetsConfigured()) {
    throw new Error('Google Sheets env vars not configured on portal');
  }
  invalidateSheetGridCache();
  const prepMode = (process.env.PORTAL_SHEET_PREP || 'enrich').trim().toLowerCase();
  const grid = await loadSheetGrid();
  if (!grid) {
    throw new Error(
      'Could not read Google Sheet — check GOOGLE_SHEETS_ID, GOOGLE_SHEETS_RANGE, and service account access',
    );
  }
  if (grid.headers.indexOf('Product URL') < 0) {
    throw new Error('Sheet header row is missing "Product URL" column');
  }

  const slot = rowIndexForUrl(grid, productUrl);
  if (!slot) {
    throw new Error('Could not find a row slot for Product URL on the sheet');
  }

  const forceBrowserCell =
    opts?.forceBrowser === 'yes' ? 'YES' : opts?.forceBrowser === 'no' ? 'NO' : '';

  if (prepMode === 'url-only') {
    await writeProductUrlCell(grid, slot.index, productUrl, grid.values.length);
    if (!slot.isNewSlot) {
      await clearOutputColumnsOnly(grid, slot.index);
    }
    await writeBatchRetryCell(grid, slot.index, grid.values.length);
    const enrichment = await enrichProductUrl(productUrl, {
      audienceGender: opts?.audienceGender,
      title: opts?.competitorTitle?.trim() || undefined,
      description: opts?.competitorDescription?.trim() || undefined,
      pageVendor: opts?.pageVendor?.trim() || undefined,
      storeProductType: opts?.storeProductType?.trim() || undefined,
    });
    if (opts?.audienceLabel?.trim()) enrichment['Target audience'] = opts.audienceLabel.trim();
    if (!String(enrichment.Vendor || '').trim()) {
      enrichment.Vendor = resolveVendorFromUrl(productUrl);
    }
    const patch: Record<string, string> = {
      ...pickLookupWriteColumns(enrichment),
    };
    if (forceBrowserCell) patch['Force browser'] = forceBrowserCell;
    if (opts?.inventoryQuantity !== undefined && Number.isFinite(opts.inventoryQuantity)) {
      patch['Inventory quantity'] = String(opts.inventoryQuantity);
    }
    if (opts?.sellPrice?.trim()) patch.Price = opts.sellPrice.trim();
    if (Object.keys(patch).length > 0) {
      await patchSheetRowColumns(productUrl, patch);
    }
  } else {
    const existing = await findSheetRowByUrl(productUrl);
    const enrichment = await enrichProductUrl(productUrl, {
      audienceGender: opts?.audienceGender,
      title: opts?.competitorTitle?.trim() || undefined,
      description: opts?.competitorDescription?.trim() || undefined,
      pageVendor: opts?.pageVendor?.trim() || undefined,
      storeProductType: opts?.storeProductType?.trim() || undefined,
    });
    if (opts?.audienceLabel?.trim()) enrichment['Target audience'] = opts.audienceLabel.trim();
    const faceId = String(opts?.modelFaceId ?? '').trim();
    if (faceId) enrichment[SHEET_COL_MODEL_FACE_ID] = faceId;
    if (existing?.SKU) enrichment.SKU = existing.SKU;
    if (opts?.inventoryQuantity !== undefined && Number.isFinite(opts.inventoryQuantity)) {
      enrichment['Inventory quantity'] = String(opts.inventoryQuantity);
    }
    if (opts?.sellPrice?.trim()) enrichment.Price = opts.sellPrice.trim();
    if (!String(enrichment.Vendor || '').trim()) {
      enrichment.Vendor = resolveVendorFromUrl(productUrl);
    }
    if (forceBrowserCell) enrichment['Force browser'] = forceBrowserCell;
    // Fresh portal Run: buildRowValues clears all output columns (incl. Cloudinary URLs).
    // Only ImgBB legacy URLs may be re-injected for n8n Photoroom skip (not Cloudinary).
    const prevImage = resolveGeneratedFrontUrl(existing ?? {});
    if (isReusableImgbbUrl(prevImage)) {
      enrichment[SHEET_COL_GENERATED_IMAGE] = prevImage;
      enrichment['Generated Front URL'] = prevImage;
    }
    const rowValues = buildRowValues(grid.headers, enrichment, true);
    await writeSheetRow(
      grid.tab,
      grid.headers,
      slot.index,
      rowValues,
      grid.values.length,
    );
  }

  invalidateSheetGridCache();
  const verify = await findSheetRowByUrl(productUrl);
  if (!verify) {
    throw new Error(
      `Sheet row was written but portal cannot read URL back — confirm tab is ${grid.tab} (same as n8n Master_Sheetv1)`,
    );
  }
}

/** @deprecated Use prepareSheetRowForProductUrl */
export async function ensureSheetRowForUrl(productUrl: string) {
  await prepareSheetRowForProductUrl(productUrl);
}

export async function findSheetRowByUrl(
  productUrl: string,
): Promise<Record<string, string> | null> {
  if (!sheetsConfigured()) return null;
  const grid = await getCachedSheetGrid();
  if (!grid || grid.values.length < 2) return null;
  return findRowInGrid(grid, productUrl);
}

export async function fetchSheetRowIfComplete(productUrl: string) {
  const row = await findSheetRowByUrl(productUrl);
  if (!row) return { row: null, complete: false };
  return { row, complete: isSheetRowComplete(row) };
}

/** Update specific columns on an existing row (e.g. AI view URLs from portal worker). */
export async function patchSheetRowColumns(
  productUrl: string,
  columns: Record<string, string>,
): Promise<void> {
  if (!sheetsConfigured()) {
    throw new Error('Google Sheets env vars not configured on portal');
  }
  invalidateSheetGridCache();
  const grid = await loadSheetGrid();
  if (!grid) throw new Error('Could not read Google Sheet');

  const slot = rowIndexForUrl(grid, productUrl);
  if (!slot || slot.isNewSlot) {
    throw new Error(`No sheet row for URL: ${productUrl}`);
  }

  const sheets = sheetsClient();
  const rowNum = slot.index + 1;
  for (const [col, val] of Object.entries(columns)) {
    const idx = grid.headers.indexOf(col);
    if (idx < 0) continue;
    await sheets.spreadsheets.values.update({
      spreadsheetId: process.env.GOOGLE_SHEETS_ID!,
      range: `${grid.tab}!${columnLetter(idx)}${rowNum}`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [[val]] },
    });
  }
  invalidateSheetGridCache();
}
