import { NextResponse } from 'next/server';
import { runBatchPreflight } from '@/lib/batch-preflight';
import type { BatchUploadBody } from '@/lib/batch-request';
import { isQaAuthFailure, requireQaSession } from '@/lib/require-qa-session';

export const runtime = 'nodejs';
// Up to 30 page peeks (6 in parallel, 40 s wall-clock budget) fit inside this.
export const maxDuration = 60;

/** Pre-flight only — creates nothing, touches no sheet. Peeks each runnable page for title + audience. */
export async function POST(req: Request) {
  const auth = await requireQaSession();
  if (isQaAuthFailure(auth)) return auth;

  let body: BatchUploadBody;
  try {
    body = (await req.json()) as BatchUploadBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  try {
    const { report, source, dbChecked, error } = await runBatchPreflight(body);
    if (error && report.rows.length === 0) {
      return NextResponse.json({ error }, { status: 400 });
    }
    return NextResponse.json({ report, source, dbChecked });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Validation failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
