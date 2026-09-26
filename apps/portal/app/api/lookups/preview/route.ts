import { NextResponse } from 'next/server';
import { computeProductEnrichment } from '@/lib/lookup-enrich';
import { getSessionUserId } from '@/lib/qa-auth';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const qaUserId = await getSessionUserId();
  if (!qaUserId) {
    return NextResponse.json({ error: 'Sign in to preview lookups.' }, { status: 401 });
  }

  let body: { url?: string; title?: string; description?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const url = String(body.url || '').trim();
  if (!url.startsWith('http')) {
    return NextResponse.json({ error: 'Paste a valid product URL' }, { status: 400 });
  }

  const { enrichment, matched } = await computeProductEnrichment(url, {
    title: String(body.title || '').trim() || undefined,
    description: String(body.description || '').trim() || undefined,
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
    'Disclosure preset ID',
    'Disclosures',
  ] as const;

  const starterPack: Record<string, string> = {};
  for (const k of sheetStarterKeys) {
    starterPack[k] = enrichment[k] ?? '';
  }

  return NextResponse.json({ enrichment, matched, starterPack });
}
