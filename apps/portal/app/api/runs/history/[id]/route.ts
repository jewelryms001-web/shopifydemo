import { NextResponse } from 'next/server';
import { getRunSnapshotById, postgresConfigured } from '@/lib/jobs-pg';
import { isQaAuthFailure, requireQaSession } from '@/lib/require-qa-session';
import { summarizeRunHistoryRow } from '@/lib/run-history';

export const runtime = 'nodejs';

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const auth = await requireQaSession();
  if (isQaAuthFailure(auth)) return auth;

  if (!postgresConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL not configured' }, { status: 503 });
  }
  const { id } = await params;
  const row = await getRunSnapshotById(id);
  if (!row) {
    return NextResponse.json({ error: 'Snapshot not found' }, { status: 404 });
  }
  const run = summarizeRunHistoryRow(
    row.id,
    row.job_id,
    row.product_url,
    row.created_at,
    row.payload_json,
    row.job_status,
    row.error_message,
    row.qa_user_id,
    row.qa_tester_name,
    row.batch_id,
    row.batch_name,
    row.job_created_at,
    row.batch_started_at,
    row.batch_finished_at,
    row.job_updated_at,
  );
  if (!run) {
    return NextResponse.json({ error: 'Invalid snapshot payload' }, { status: 500 });
  }
  return NextResponse.json({ run });
}
