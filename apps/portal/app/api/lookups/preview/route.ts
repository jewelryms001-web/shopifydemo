import { NextResponse } from 'next/server';
import { detectUnisexFromUrl, parseAudienceGender, resolveLookupGender } from '@/lib/audience-gender';
import {
  buildSheetWritePreview,
  computeProductEnrichment,
  getLookupCacheSource,
} from '@/lib/lookup-enrich';
import { getSessionUserId } from '@/lib/qa-auth';
import { peekProductUrl, PEEK_DESCRIPTION_MAX_CHARS, type ProductPeek } from '@/lib/product-peek';
import type { AudienceChoice } from '@/lib/audience-gender';

export const runtime = 'nodejs';
export const maxDuration = 30;

function peekSummary(peek: ProductPeek | null) {
  if (!peek) return null;
  return {
    ok: peek.ok,
    method: peek.method,
    error: peek.error,
    title: peek.title,
    description: peek.description,
    productType: peek.productType,
    vendor: peek.vendor,
    audience: peek.audience,
    ms: peek.ms,
  };
}

/**
 * Same decision path as POST /api/jobs/start, minus the sheet write and n8n trigger: peek the page
 * when the URL is genderless or no title was typed, resolve audience, run lookup rules.
 */
export async function POST(req: Request) {
  const qaUserId = await getSessionUserId();
  if (!qaUserId) {
    return NextResponse.json({ error: 'Sign in to preview lookups.' }, { status: 401 });
  }

  let body: {
    url?: string;
    title?: string;
    description?: string;
    audienceChoice?: AudienceChoice;
    skipPeek?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const url = String(body.url || '').trim();
  if (!url.startsWith('http')) {
    return NextResponse.json({ error: 'Paste a valid product URL' }, { status: 400 });
  }

  const choice = (body.audienceChoice || 'auto') as AudienceChoice;
  const resolved = resolveLookupGender(url, choice);
  const typedTitle = String(body.title || '').trim();
  const typedDescription = String(body.description || '').trim();
  let lookupGender = resolved.lookupGender;
  let audienceSource: 'manual' | 'url' | 'page' | 'unset' = resolved.audienceSource;

  let peek: ProductPeek | null = null;
  if ((!lookupGender || !typedTitle) && !body.skipPeek) {
    peek = await peekProductUrl(url, {
      timeoutMs: lookupGender ? 6_000 : 10_000,
      audienceOverride: parseAudienceGender(choice),
      titleHint: typedTitle || undefined,
      descriptionHint: typedDescription || undefined,
      withLookups: false,
    });
    if (!lookupGender && peek.audience.confident && peek.audience.gender) {
      lookupGender = peek.audience.gender;
      audienceSource = 'page';
    }
  }

  if (!lookupGender) {
    if (choice === 'unisex') {
      const guess = peek?.audience.gender
        ? ` Best guess: ${peek.audience.gender} (${peek.audience.confidence}%).`
        : '';
      return NextResponse.json(
        {
          error: `Unisex pick — lookups need a confident Men or Women signal from the page.${guess}`,
          genderAmbiguous: true,
          needsAudience: true,
          unisexUrl: true,
          detectedFromUrl: resolved.detectedFromUrl,
          peek: peekSummary(peek),
        },
        { status: 400 },
      );
    }
    if (detectUnisexFromUrl(url) && choice === 'auto') {
      return NextResponse.json(
        {
          error:
            'Unisex URL — pick Men, Women, or Unisex first, then check lookups again (blank products are often tagged Men and Women).',
          genderAmbiguous: true,
          needsAudience: true,
          unisexUrl: true,
          detectedFromUrl: resolved.detectedFromUrl,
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
        error: `${resolved.message || 'Choose Men, Women, or Kids for this URL'}${guess}`,
        genderAmbiguous: true,
        needsAudience: true,
        detectedFromUrl: resolved.detectedFromUrl,
        peek: peekSummary(peek),
      },
      { status: 400 },
    );
  }

  const { enrichment, matched } = await computeProductEnrichment(url, {
    title: typedTitle || (peek?.ok ? peek.title : '') || undefined,
    description: [typedDescription, peek?.ok ? peek.description : '', peek?.ok ? peek.productType : '']
      .filter(Boolean)
      .join(' ') || undefined,
    audienceGender: lookupGender,
  });

  const { sheetWritePreview, missingKeys, missingCriticalKeys } =
    buildSheetWritePreview(enrichment);
  if (choice === 'unisex') {
    sheetWritePreview['Target audience'] = 'Unisex';
  }

  const titleUsed =
    typedTitle ||
    (peek?.ok ? peek.title : '') ||
    '';
  const descriptionUsed = [typedDescription, peek?.ok ? peek.description : '', peek?.ok ? peek.productType : '']
    .filter(Boolean)
    .join(' ');

  return NextResponse.json({
    enrichment,
    lookupSource: getLookupCacheSource(),
    matched: { ...matched, audienceSource },
    /** @deprecated use sheetWritePreview — kept for older clients */
    starterPack: sheetWritePreview,
    sheetWritePreview,
    missingKeys,
    missingCriticalKeys,
    inputsUsed: {
      title: titleUsed,
      description: descriptionUsed,
      descriptionCharCount: descriptionUsed.length,
      peekDescriptionCap: PEEK_DESCRIPTION_MAX_CHARS,
      titleFromPeek: Boolean(!typedTitle && peek?.ok && peek.title),
      descriptionFromPeek: Boolean(!typedDescription && peek?.ok && peek.description),
    },
    audienceGender: lookupGender,
    audienceSource,
    peek: peekSummary(peek),
  });
}
