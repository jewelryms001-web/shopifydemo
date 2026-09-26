import { NextResponse } from 'next/server';
import { listLookupDatasetsSummary } from '@/lib/lookup-store';
import { getSessionUserId } from '@/lib/qa-auth';

export const runtime = 'nodejs';

export async function GET() {
  const qaUserId = await getSessionUserId();
  if (!qaUserId) {
    return NextResponse.json({ error: 'Sign in to view lookup tables.' }, { status: 401 });
  }
  const summary = await listLookupDatasetsSummary();
  return NextResponse.json(summary);
}
