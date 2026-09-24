import { NextResponse } from 'next/server';
import { getRunSnapshotById, postgresConfigured } from '@/lib/jobs-pg';
import { summarizeRunHistoryRow } from '@/lib/run-history';

export const runtime = 'nodejs';

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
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
  );
  if (!run) {
    return NextResponse.json({ error: 'Invalid snapshot payload' }, { status: 500 });
  }
  return NextResponse.json({ run });
}
