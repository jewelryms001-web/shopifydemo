import { NextResponse } from 'next/server';
import { verifyPortalInternalRequest } from '@/lib/portal-internal-auth';
import { runAiViewsHealthCheck } from '@/lib/providers/gemini-health';

export const runtime = 'nodejs';
export const maxDuration = 300;

/** Test Gemini + ImgBB from the live portal (same secret as n8n). */
export async function GET(req: Request) {
  const authFail = verifyPortalInternalRequest(req);
  if (authFail) return authFail;

  const url = new URL(req.url);
  const skipImage =
    url.searchParams.get('skipImage') === '1' ||
    url.searchParams.get('skipImage') === 'true';

  try {
    const report = await runAiViewsHealthCheck({ testImage: !skipImage });
    return NextResponse.json({
      ...report,
      hint: report.ok
        ? 'Gemini + storage look good. If n8n still fails, check model face on Connect and sheet row.'
        : 'Fix the first failing step above, redeploy if you changed env, then retry.',
      curl: 'curl -s "https://YOUR-PORTAL.onrender.com/api/internal/ai-views-health?skipImage=1" -H "X-Portal-Secret: YOUR_SECRET"',
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  return GET(req);
}
