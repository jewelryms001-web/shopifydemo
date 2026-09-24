import { NextResponse } from 'next/server';
import { encodeQaSession, sessionCookieOptions } from '@/lib/qa-auth';
import { createQaUser } from '@/lib/qa-users-pg';
import { postgresConfigured } from '@/lib/jobs-pg';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  if (!postgresConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL not configured' }, { status: 503 });
  }
  let body: { email?: string; password?: string; displayName?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  try {
    const user = await createQaUser(
      String(body.email || ''),
      String(body.displayName || ''),
      String(body.password || ''),
    );
    const res = NextResponse.json({ user });
    res.cookies.set(sessionCookieOptions(encodeQaSession(user.id)));
    return res;
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Registration failed';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
