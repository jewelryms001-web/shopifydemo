import { NextResponse } from 'next/server';
import { rerunRowSet, rowsFromUploadBody, type BatchUploadBody } from '@/lib/batch-request';
import { validateBatchRows } from '@/lib/batch-validate';
import { lookupLiveUrls } from '@/lib/batches-pg';
import { postgresConfigured } from '@/lib/prisma';
import { isQaAuthFailure, requireQaSession } from '@/lib/require-qa-session';

export const runtime = 'nodejs';

/** Pre-flight only — creates nothing, touches no sheet. */
export async function POST(req: Request) {
  const auth = await requireQaSession();
  if (isQaAuthFailure(auth)) return auth;

  let body: BatchUploadBody;
  try {
    body = (await req.json()) as BatchUploadBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const { rows, source, error } = rowsFromUploadBody(body);
  if (error && rows.length === 0) {
    return NextResponse.json({ error }, { status: 400 });
  }

  try {
    const live = postgresConfigured()
      ? await lookupLiveUrls(rows.map((r) => r.url))
      : { running: new Set<string>(), done: new Map() };
    const report = validateBatchRows(rows, live, { rerunRows: rerunRowSet(body) });
    return NextResponse.json({ report, source, dbChecked: postgresConfigured() });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Validation failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
