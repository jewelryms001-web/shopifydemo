import { NextResponse } from 'next/server';
import { findSheetRowByUrl, prepareSheetRowForProductUrl } from '@/lib/google-sheets';
import { getSessionUserId } from '@/lib/qa-auth';
import { createJob, updateJobSheetBaseline, updateJobStatus } from '@/lib/jobs-pg';
import { sheetRowFingerprint } from '@/lib/sheet-to-product';
import { getIntegrationMode } from '@/lib/integration';
import {
  n8nExecutionsDashboardUrl,
  triggerN8nProductUrl,
} from '@/lib/n8n-webhook';
import {
  detectGenderFromUrl,
  detectUnisexFromUrl,
  parseAudienceChoice,
  parseAudienceGender,
} from '@/lib/audience-gender';
import type { ModelFaceAudience } from '@/lib/model-face-audience';
import { resolveModelFaceForRun } from '@/lib/model-faces-pg';
import { processProductFromUrl } from '@/lib/process-product';
import { insertProduct } from '@/lib/db';
import { peekProductUrl, type ProductPeek } from '@/lib/product-peek';
import { parseSellPrice, parseVariantQty } from '@/lib/variant-commerce';

export const runtime = 'nodejs';
export const maxDuration = 60;

/** Slice of the peek the Product tab shows next to the audience picker. */
function peekSummary(peek: ProductPeek | null) {
  if (!peek) return null;
  return {
    ok: peek.ok,
    method: peek.method,
    error: peek.error,
    title: peek.title,
    productType: peek.productType,
    audience: peek.audience,
  };
}

export async function POST(req: Request) {
  let body: {
    url?: string;
    audienceGender?: string;
    audienceChoice?: string;
    competitorTitle?: string;
    competitorDescription?: string;
    /** Set by the Product tab when the user explicitly wants no page read (typed hints only). */
    skipPeek?: boolean;
    /** Optional — else default face for run audience (Connect → Model faces). */
    modelFaceId?: string;
    /** Stock on every scraped variant. Blank uses the portal default (5). */
    variantQty?: number | string;
    /** Optional sell price for every variant. Blank keeps the competitor price. */
    sellPrice?: string;
    /** Browserless scrape: auto (n8n rules), yes, or no. */
    forceBrowser?: 'auto' | 'yes' | 'no';
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const url = String(body.url || '').trim();
  if (!url.startsWith('http')) {
    return NextResponse.json({ error: 'Paste a valid product URL (https://…)' }, { status: 400 });
  }

  if (getIntegrationMode() === 'demo') {
    const product = await processProductFromUrl(url);
    const id = insertProduct(product);
    return NextResponse.json({ mode: 'demo', product, id });
  }

  let startedJobId: string | null = null;
  try {
    const qaUserId = await getSessionUserId();
    if (!qaUserId) {
      return NextResponse.json(
        { error: 'Sign in as a QA tester before running the pipeline.' },
        { status: 401 },
      );
    }
    const audienceChoice = parseAudienceChoice(body.audienceChoice ?? body.audienceGender);
    const isUnisexPick = audienceChoice === 'unisex';
    const manualAudience = isUnisexPick ? null : parseAudienceGender(body.audienceGender);
    const detectedAudience = isUnisexPick ? null : detectGenderFromUrl(url);
    const typedTitle = String(body.competitorTitle || '').trim();
    const typedDescription = String(body.competitorDescription || '').trim();
    let audienceGender = manualAudience ?? detectedAudience;
    let audienceSource: 'manual' | 'url' | 'page' = manualAudience ? 'manual' : 'url';

    // Portal peek: read the page once BEFORE n8n so lookups get the real title/description and a
    // genderless URL can still run when the page text is clear. Fail-soft — never blocks a run.
    let peek: ProductPeek | null = null;
    const needPeek = !audienceGender || !typedTitle;
    if (needPeek && !body.skipPeek) {
      peek = await peekProductUrl(url, {
        timeoutMs: audienceGender ? 6_000 : 10_000,
        audienceOverride: manualAudience,
        titleHint: typedTitle || undefined,
        descriptionHint: typedDescription || undefined,
        withLookups: false,
      });
      if (!audienceGender && peek.audience.confident && peek.audience.gender) {
        audienceGender = peek.audience.gender;
        audienceSource = 'page';
      }
    }

    if (!audienceGender) {
      if (isUnisexPick) {
        const guess = peek?.audience.gender
          ? ` Best guess from the page: ${peek.audience.gender} (${peek.audience.confidence}%) — choose Men or Women for routing.`
          : peek && !peek.ok
            ? ` The page could not be read (${peek.error ?? 'fetch failed'}).`
            : '';
        return NextResponse.json(
          {
            error: `Unisex pick — the page has no confident Men / Women signal for lookups.${guess}`,
            needsAudience: true,
            unisexUrl: true,
            peek: peekSummary(peek),
          },
          { status: 400 },
        );
      }
      if (detectUnisexFromUrl(url) && !manualAudience) {
        return NextResponse.json(
          {
            error:
              'Unisex URL (/collections/unisex-… or similar). Pick Men, Women, or Unisex on the Product tab before Run — blank tees are tagged for both and we will not auto-guess.',
            needsAudience: true,
            unisexUrl: true,
            peek: peekSummary(peek),
          },
          { status: 400 },
        );
      }
      const guess = peek?.audience.gender
        ? ` Best guess from the page: ${peek.audience.gender} (${peek.audience.confidence}%) — confirm it.`
        : peek && !peek.ok
          ? ` The page could not be read (${peek.error ?? 'fetch failed'}).`
          : peek
            ? ' The page title has no Men / Women / Kids words either.'
            : '';
      return NextResponse.json(
        {
          error: `This URL has no /men/, /women/, or /kids/ path.${guess} Choose Men, Women, or Kids on the Product tab before Run.`,
          needsAudience: true,
          peek: peekSummary(peek),
        },
        { status: 400 },
      );
    }

    const qtyParsed = parseVariantQty(body.variantQty);
    if (!qtyParsed.ok) {
      return NextResponse.json({ error: qtyParsed.error }, { status: 400 });
    }
    const priceParsed = parseSellPrice(body.sellPrice);
    if (!priceParsed.ok) {
      return NextResponse.json({ error: priceParsed.error }, { status: 400 });
    }

    const runFaceAudience = audienceGender as ModelFaceAudience;
    const resolvedFace = await resolveModelFaceForRun({
      modelFaceId: body.modelFaceId,
      audience: runFaceAudience,
    });

    const job = await createJob(url, qaUserId);
    startedJobId = job.id;
    const forceBrowser =
      body.forceBrowser === 'yes' || body.forceBrowser === 'no' || body.forceBrowser === 'auto'
        ? body.forceBrowser
        : 'auto';

    await prepareSheetRowForProductUrl(url, {
      audienceGender,
      audienceLabel: isUnisexPick ? 'Unisex' : undefined,
      competitorTitle: typedTitle || (peek?.ok ? peek.title : '') || undefined,
      competitorDescription: typedDescription || (peek?.ok ? peek.description : '') || undefined,
      modelFaceId: resolvedFace?.id,
      inventoryQuantity: qtyParsed.qty,
      sellPrice: priceParsed.price ?? undefined,
      forceBrowser,
      pageVendor: peek?.vendor?.trim() || undefined,
      storeProductType: peek?.productType?.trim() || undefined,
    });
    const baselineRow = await findSheetRowByUrl(url);
    if (baselineRow) {
      await updateJobSheetBaseline(job.id, sheetRowFingerprint(baselineRow));
    }
    const { sentAt: webhookSentAt } = await triggerN8nProductUrl(url, job.id);
    await updateJobStatus(job.id, 'running');
    return NextResponse.json({
      mode: 'n8n',
      jobId: job.id,
      status: 'running',
      productUrl: url,
      audienceGender,
      audienceSource,
      peek: peekSummary(peek),
      modelFaceId: resolvedFace?.id ?? null,
      modelFaceName: resolvedFace?.name ?? null,
      webhookSentAt,
      n8nExecutionsUrl: n8nExecutionsDashboardUrl(),
      note: 'Portal cannot stream n8n live — open Executions in n8n. If Google Sheets trigger is active, each Run may start ~2 executions.',
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed to start job';
    // A job row created before the sheet write / webhook failed must not linger as `queued`
    // (the batch validator would otherwise report the URL as "already running" forever).
    if (startedJobId) {
      await updateJobStatus(startedJobId, 'failed', message).catch(() => undefined);
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
