import { NextResponse } from 'next/server';
import { getLatestDemoRun } from '@/lib/db';

export const runtime = 'nodejs';

export async function GET() {
  const run = getLatestDemoRun();
  if (!run) return NextResponse.json({ run: null });
  return NextResponse.json({ run });
}
