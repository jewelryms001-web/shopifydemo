import { NextResponse } from 'next/server';
import { findSheetRowByUrl } from '@/lib/google-sheets';
import { resolveVendorFromUrl } from '@/lib/lookup-enrich';
import { imageViewsSummary, resolveGeneratedFrontUrl } from '@/lib/image-views';
import {
  isSheetRowComplete,
  mapSheetRowToProduct,
  sheetRowFingerprint,
} from '@/lib/sheet-to-product';

export const runtime = 'nodejs';

/** Latest Google Sheet row for a product URL (no job required). */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const url = String(searchParams.get('url') || '').trim();
  if (!url.startsWith('http')) {
    return NextResponse.json(
      { error: 'Query param url must be https://…' },
      { status: 400 },
    );
  }

  try {
    const row = await findSheetRowByUrl(url);
    if (!row) {
      return NextResponse.json({
        sheetRowFound: false,
        product: null,
        sheetPreview: null,
        complete: false,
        fingerprint: null,
        polledAt: new Date().toISOString(),
      });
    }

    const product = mapSheetRowToProduct(row, url);
    const shopify = product.shopifyProductUrl || '';
    const views = imageViewsSummary(row);
    const sheetPreview = {
      scrapeStatus: row['Scrape Status'] || '',
      qaStatus: row['QA Status'] || '',
      title: row['Title'] || '',
      productImageUrl: row['Product image URL'] || '',
      generatedImageUrl: resolveGeneratedFrontUrl(row),
      generatedFrontUrl: views.frontUrl,
      generatedBackUrl: views.backUrl,
      generatedMaterialUrl: views.materialUrl,
      imageViewsStatus: views.status,
      modelFaceId: views.modelFaceId,
      shopifyProductUrl: shopify,
      vendor: product.vendor || resolveVendorFromUrl(url),
    };

    return NextResponse.json({
      sheetRowFound: true,
      product,
      sheetPreview,
      complete: isSheetRowComplete(row),
      fingerprint: sheetRowFingerprint(row),
      polledAt: new Date().toISOString(),
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Sheet read failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
