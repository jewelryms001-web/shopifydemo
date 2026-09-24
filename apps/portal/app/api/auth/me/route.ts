import { NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/qa-auth';
import { getQaUserById } from '@/lib/qa-users-pg';
import { postgresConfigured } from '@/lib/jobs-pg';

export const runtime = 'nodejs';

export async function GET() {
  if (!postgresConfigured()) {
    return NextResponse.json({ user: null, authConfigured: false });
  }
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ user: null, authConfigured: true });
  }
  const user = await getQaUserById(userId);
  return NextResponse.json({ user, authConfigured: true });
}
