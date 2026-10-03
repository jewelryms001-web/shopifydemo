import { NextResponse } from 'next/server';
import { findSheetRowByUrl, patchSheetRowColumns } from '@/lib/google-sheets';
import { IMAGE_VIEWS_STATUS } from '@/lib/image-views';
import { verifyPortalInternalRequest } from '@/lib/portal-internal-auth';
import {
  aiProductViewsEnabled,
  generateProductViewsForSheetRow,
  sheetPatchFromGeneratedViews,
} from '@/lib/product-view-generator';
import { aiViewsProviderStatus } from '@/lib/ai-views-provider';
import { classifyAiError } from '@/lib/ai-error-codes';
import { formatGeminiQuotaHint } from '@/lib/providers/gemini-ai';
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
      ai: aiViewsProviderStatus(),
      hint:
        'Set PORTAL_AI_VIEWS_PROVIDER + provider key (GEMINI_API_KEY, REPLICATE_API_TOKEN, FAL_KEY, STABILITY_API_KEY, or OPENAI_API_KEY) and IMGBB_API_KEY. Use mock for free tests. Face: Connect → Model faces + sheet Model face ID.',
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

    const failedStatus = String(views.status || '').startsWith(IMAGE_VIEWS_STATUS.FAILED);

    const imagesReady =
      Boolean(views.frontUrl) &&
      (views.status === IMAGE_VIEWS_STATUS.READY ||
        views.status === IMAGE_VIEWS_STATUS.PARTIAL ||
        views.status === IMAGE_VIEWS_STATUS.MOCK);

    return NextResponse.json({
      ok: imagesReady,
      skipPhotoroom,
      status: views.status,
      frontUrl: views.frontUrl,
      backUrl: views.backUrl,
      materialUrl: views.materialUrl,
      modelFaceId: views.modelFaceId,
      modelFaceName: views.modelFaceName,
      errors: views.errors,
      skipped: views.skipped,
      scenesUsed: views.scenesUsed,
      scenePack: views.scenePack,
      ai: aiViewsProviderStatus(),
      healthCheck:
        'GET /api/internal/ai-views-health?skipImage=1 with same X-Portal-Secret to test Gemini key',
      ...(failedStatus && !skipPhotoroom
        ? {
            error: views.errors[0] || views.status,
            errorCode: classifyAiError(views.errors.join(' ')),
            hint:
              formatGeminiQuotaHint(views.errors.join(' ')) ||
              (views.errors.join(' ').includes('requires credit')
                ? 'Replicate: add billing credit at replicate.com/account/billing — or switch PORTAL_AI_VIEWS_PROVIDER to leonardo/gemini. Connect → AI views test.'
                : views.status.includes('NO_MODEL_FACE')
                  ? 'Connect → Model faces: add a default for Men/Women/Kids/Unisex'
                  : 'Connect → AI views — test API keys (Render env)'),
          }
        : {}),
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'generate-product-views failed';
    await patchSheetRowColumns(productUrl, {
      'Image views status': `${IMAGE_VIEWS_STATUS.FAILED}:${message.slice(0, 120)}`,
    }).catch(() => undefined);
    return NextResponse.json(
      {
        ok: false,
        skipPhotoroom: false,
        error: message,
        ai: aiViewsProviderStatus(),
        healthCheck:
          'GET /api/internal/ai-views-health?skipImage=1 with same X-Portal-Secret to test Gemini key',
      },
      { status: 502 },
    );
  }
}
