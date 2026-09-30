import { NextResponse } from 'next/server';
import { rerunRowSet, rowsFromUploadBody, type BatchUploadBody } from '@/lib/batch-request';
import { validateBatchRows } from '@/lib/batch-validate';
import { createBatchFromReport, listBatches, lookupLiveUrls } from '@/lib/batches-pg';
import { postgresConfigured } from '@/lib/prisma';
import { isQaAuthFailure, requireQaSession } from '@/lib/require-qa-session';

export const runtime = 'nodejs';

export async function GET() {
  const auth = await requireQaSession();
  if (isQaAuthFailure(auth)) return auth;
  if (!postgresConfigured()) {
    return NextResponse.json({ configured: false, batches: [] });
  }
  try {
    const batches = await listBatches(20);
    return NextResponse.json({ configured: true, batches });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed to list batches';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * Re-validates server-side (the report from /validate is never trusted), then saves the batch as
 * `ready`. Running it is the dispatcher's job (B3) — nothing is sent to n8n or the sheet here.
 */
export async function POST(req: Request) {
  const auth = await requireQaSession();
  if (isQaAuthFailure(auth)) return auth;
  if (!postgresConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL not set — batches need Postgres' }, { status: 503 });
  }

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
    const live = await lookupLiveUrls(rows.map((r) => r.url));
    const report = validateBatchRows(rows, live, { rerunRows: rerunRowSet(body) });
    if (!report.ok) {
      return NextResponse.json(
        { error: report.blockingErrors[0] || 'Batch failed validation', report },
        { status: 422 },
      );
    }
    const name =
      String(body.name || '').trim().slice(0, 120) ||
      `Batch ${new Date().toISOString().slice(0, 16).replace('T', ' ')} (${report.counts.willRun} URLs)`;
    const batch = await createBatchFromReport({
      name,
      source,
      rows: report.rows,
      createdByQaUserId: auth,
    });
    return NextResponse.json({ batch, report }, { status: 201 });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed to save batch';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
