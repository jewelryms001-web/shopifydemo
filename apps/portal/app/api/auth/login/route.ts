import { NextResponse } from 'next/server';
import { encodeQaSession, sessionCookieOptions } from '@/lib/qa-auth';
import { authenticateQaUser } from '@/lib/qa-users-pg';
import { postgresConfigured } from '@/lib/jobs-pg';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  if (!postgresConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL not configured' }, { status: 503 });
  }
  let body: { email?: string; password?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const user = await authenticateQaUser(String(body.email || ''), String(body.password || ''));
  if (!user) {
    return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
  }
  const res = NextResponse.json({ user });
  res.cookies.set(sessionCookieOptions(encodeQaSession(user.id)));
  return res;
}
