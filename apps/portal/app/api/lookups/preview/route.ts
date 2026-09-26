import { NextResponse } from 'next/server';
import { resolveLookupGender } from '@/lib/audience-gender';
import { computeProductEnrichment } from '@/lib/lookup-enrich';
import { getSessionUserId } from '@/lib/qa-auth';
import type { AudienceChoice } from '@/lib/audience-gender';

export const runtime = 'nodejs';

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
  if (!resolved.canRun || !resolved.lookupGender) {
    return NextResponse.json(
      {
        error: resolved.message || 'Choose Men, Women, or Kids for this URL',
        genderAmbiguous: true,
        detectedFromUrl: resolved.detectedFromUrl,
      },
      { status: 400 },
    );
  }

  const { enrichment, matched } = await computeProductEnrichment(url, {
    title: String(body.title || '').trim() || undefined,
    description: String(body.description || '').trim() || undefined,
    audienceGender: resolved.lookupGender,
  });

  const sheetStarterKeys = [
    'Vendor',
    'Type',
    'Collection',
    'Variant preset ID',
    'Option 1 name',
    'Option 1 values',
    'Option 2 name',
    'Option 2 values',
    'Prompt ID',
    'Shopify Category',
    'Target audience',
    'Disclosure preset ID',
    'Disclosures',
  ] as const;

  const starterPack: Record<string, string> = {};
  for (const k of sheetStarterKeys) {
    starterPack[k] = enrichment[k] ?? '';
  }

  return NextResponse.json({ enrichment, matched, starterPack });
}
