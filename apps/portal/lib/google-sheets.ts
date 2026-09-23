import { google } from 'googleapis';
import { isSheetRowComplete, normalizeProductUrl } from './sheet-to-product';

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

/** Write Product URL on first empty URL row, else append (avoids always landing on row 15+). */
export async function ensureSheetRowForUrl(productUrl: string) {
  if (!sheetsConfigured()) return;
  const normalized = normalizeProductUrl(productUrl);
  const existing = await findSheetRowByUrl(productUrl);
  if (existing) return;

  const sheets = sheetsClient();
  const range = process.env.GOOGLE_SHEETS_RANGE!;
  const tab = range.split('!')[0] || 'Products';
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: process.env.GOOGLE_SHEETS_ID!,
    range,
  });
  const values = res.data.values || [];
  if (values.length === 0) return;

  const headers = values[0].map((h) => String(h).trim());
  const urlIdx = headers.indexOf('Product URL');
  const col = urlIdx >= 0 ? columnLetter(urlIdx) : 'A';

  for (let i = 1; i < values.length; i++) {
    const rowUrl = String(values[i]?.[urlIdx] ?? '').trim();
    if (rowUrl) continue;
    const rowNum = i + 1;
    await sheets.spreadsheets.values.update({
      spreadsheetId: process.env.GOOGLE_SHEETS_ID!,
      range: `${tab}!${col}${rowNum}`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [[normalized]] },
    });
    return;
  }

  await sheets.spreadsheets.values.append({
    spreadsheetId: process.env.GOOGLE_SHEETS_ID!,
    range: `${tab}!${col}:${col}`,
    valueInputOption: 'USER_ENTERED',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [[normalized]] },
  });
}

export async function findSheetRowByUrl(
  productUrl: string,
): Promise<Record<string, string> | null> {
  if (!sheetsConfigured()) return null;
  const normalized = normalizeProductUrl(productUrl);
  const sheets = sheetsClient();
  const range = process.env.GOOGLE_SHEETS_RANGE!;
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: process.env.GOOGLE_SHEETS_ID!,
    range,
  });
  const values = res.data.values;
  if (!values || values.length < 2) return null;

  const headers = values[0].map((h) => String(h).trim());
  const urlIdx = headers.indexOf('Product URL');
  if (urlIdx < 0) return null;

  for (let i = 1; i < values.length; i++) {
    const rowArr = values[i];
    const rowUrl = String(rowArr[urlIdx] ?? '').trim();
    if (!rowUrl) continue;
    if (normalizeProductUrl(rowUrl) !== normalized) continue;
    const row: Record<string, string> = {};
    headers.forEach((h, j) => {
      row[h] = String(rowArr[j] ?? '').trim();
    });
    return row;
  }
  return null;
}

export async function fetchSheetRowIfComplete(productUrl: string) {
  const row = await findSheetRowByUrl(productUrl);
  if (!row) return { row: null, complete: false };
  return { row, complete: isSheetRowComplete(row) };
}
