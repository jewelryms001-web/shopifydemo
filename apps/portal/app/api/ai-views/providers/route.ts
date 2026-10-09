import { NextResponse } from 'next/server';
import { AI_PROVIDER_CATALOG, resolvedModelsFromEnv } from '@/lib/ai-provider-catalog';
import { aiViewsProviderStatus } from '@/lib/ai-views-provider';
import { getSessionUserId } from '@/lib/qa-auth';

export const runtime = 'nodejs';

/** Catalog + Render env status (no secrets). QA sign-in required. */
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in to view AI provider tests.' }, { status: 401 });
  }

  const status = aiViewsProviderStatus();
  return NextResponse.json({
    ok: true,
    status,
    catalog: AI_PROVIDER_CATALOG,
    modelsFromEnv: resolvedModelsFromEnv(),
    hint: 'POST /api/ai-views/test with { provider, includeImage } to run live tests using Render env keys.',
  });
}
