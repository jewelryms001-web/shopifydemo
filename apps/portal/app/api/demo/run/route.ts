import { NextResponse } from 'next/server';
import { buildDemoResult } from '@/lib/demo-payload';
import { getDemoRunById, insertDemoRun } from '@/lib/db';

export const runtime = 'nodejs';

export async function POST() {
  const payload = buildDemoResult();
  const id = insertDemoRun(payload);
  const run = getDemoRunById(id);
  return NextResponse.json({ run });
}
