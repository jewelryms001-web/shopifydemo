import { NextResponse } from 'next/server';
import { findSheetRowByUrl, patchSheetRowColumns } from '@/lib/google-sheets';
import { IMAGE_VIEWS_STATUS } from '@/lib/image-views';
import { verifyPortalInternalRequest } from '@/lib/portal-internal-auth';
import {
  aiProductViewsEnabled,
  generateProductViewsForSheetRow,
  sheetPatchFromGeneratedViews,
} from '@/lib/product-view-generator';
import { normalizeProductUrl } from '@/lib/sheet-to-product';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function POST(req: Request) {
  const authFail = verifyPortalInternalRequest(req);
  if (authFail) return authFail;

  if (!aiProductViewsEnabled()) {
    // 200 so n8n HTTP node does not stop the run; downstream uses skipPhotoroom → Photoroom.
    return NextResponse.json({
      ok: false,
      skipPhotoroom: false,
      skipped: true,
      reason: 'AI views not configured',
      hint:
        'Set OPENAI_API_KEY + IMGBB_API_KEY for real AI, or PORTAL_AI_VIEWS_PROVIDER=mock on Render for free pipeline tests (no OpenAI). Otherwise n8n uses Photoroom.',
    });
  }

  let body: { product_url?: string; productUrl?: string; force?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const productUrl = normalizeProductUrl(
    String(body.product_url || body.productUrl || '').trim(),
  );
  if (!productUrl.startsWith('http')) {
    return NextResponse.json({ error: 'product_url required' }, { status: 400 });
  }

  const row = await findSheetRowByUrl(productUrl);
  if (!row) {
    return NextResponse.json({ error: 'Sheet row not found for URL' }, { status: 404 });
  }

  try {
    const views = await generateProductViewsForSheetRow(row, { force: Boolean(body.force) });
    const patch = sheetPatchFromGeneratedViews(views, views.modelFaceId);
    await patchSheetRowColumns(productUrl, patch);

    const skipPhotoroom = Boolean(
      views.frontUrl &&
        (views.status === IMAGE_VIEWS_STATUS.READY ||
          views.status === IMAGE_VIEWS_STATUS.PARTIAL ||
          views.status === IMAGE_VIEWS_STATUS.MOCK),
    );

    return NextResponse.json({
      ok: skipPhotoroom,
      skipPhotoroom,
      status: views.status,
      frontUrl: views.frontUrl,
      backUrl: views.backUrl,
      materialUrl: views.materialUrl,
      errors: views.errors,
      skipped: views.skipped,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'generate-product-views failed';
    await patchSheetRowColumns(productUrl, {
      'Image views status': `${IMAGE_VIEWS_STATUS.FAILED}:${message.slice(0, 120)}`,
    }).catch(() => undefined);
    return NextResponse.json({ ok: false, skipPhotoroom: false, error: message }, { status: 500 });
  }
}
