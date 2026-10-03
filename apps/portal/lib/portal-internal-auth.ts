import { NextResponse } from 'next/server';

/** Shared secret with n8n (same as X-Portal-Secret on webhook). */
export function portalInternalSecret(): string {
  return (
    process.env.PORTAL_INTERNAL_SECRET?.trim() ||
    process.env.N8N_WEBHOOK_SECRET?.trim() ||
    ''
  );
}

export function verifyPortalInternalRequest(req: Request): NextResponse | null {
  const expected = portalInternalSecret();
  if (!expected) {
    return NextResponse.json(
      { error: 'PORTAL_INTERNAL_SECRET or N8N_WEBHOOK_SECRET not configured' },
      { status: 503 },
    );
  }
  const got = req.headers.get('x-portal-secret')?.trim() || '';
  if (got !== expected) {
    return NextResponse.json({ error: 'Invalid X-Portal-Secret' }, { status: 401 });
  }
  return null;
}
