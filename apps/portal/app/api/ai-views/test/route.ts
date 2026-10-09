import { NextResponse } from 'next/server';
import { testAiProvider, testAllAiProviders } from '@/lib/ai-provider-test';
import { parseAiViewsProvider, type AiViewsProvider } from '@/lib/ai-views-provider';
import { getSessionUserId } from '@/lib/qa-auth';

export const runtime = 'nodejs';
export const maxDuration = 300;

/** Live API tests using keys already on Render (no key paste in browser). */
export async function POST(req: Request) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in to run AI provider tests.' }, { status: 401 });
  }

  let body: { provider?: string; includeImage?: boolean; all?: boolean };
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const includeImage = Boolean(body.includeImage);

  if (body.all || String(body.provider || '').toLowerCase() === 'all') {
    const out = await testAllAiProviders({ includeImage });
    return NextResponse.json({ ok: out.results.every((r) => r.ok), ...out });
  }

  const provider =
    parseAiViewsProvider(body.provider) ??
    (['gemini', 'cloudflare', 'replicate', 'leonardo', 'openai', 'fal', 'stability', 'mock'].includes(
      String(body.provider || '').toLowerCase(),
    )
      ? (String(body.provider).toLowerCase() as AiViewsProvider)
      : 'replicate');

  const report = await testAiProvider(provider, { includeImage });
  return NextResponse.json({
    ok: report.ok,
    report,
    summary: report.ok
      ? `${provider}: all steps passed`
      : `${provider}: ${report.tests.find((t) => !t.ok)?.code || 'FAILED'} — ${report.tests.find((t) => !t.ok)?.message || ''}`,
  });
}
