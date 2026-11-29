import { NextResponse } from 'next/server';
import {
  countJobsByStatus,
  countJobsWithoutSnapshot,
  countRunSnapshots,
  listRunSnapshots,
  postgresConfigured,
} from '@/lib/jobs-pg';
import { isQaAuthFailure, requireQaSession } from '@/lib/require-qa-session';
import { summarizeRunHistoryRow } from '@/lib/run-history';
import { applySnapshotFilters, parseSnapshotFilters } from '@/lib/snapshot-filters';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const auth = await requireQaSession();
  if (isQaAuthFailure(auth)) return auth;

  if (!postgresConfigured()) {
    return NextResponse.json({
      configured: false,
      runs: [],
      message: 'DATABASE_URL not set — run history lives on Render Postgres after each finished Run.',
    });
  }

  const { searchParams } = new URL(req.url);
  const limit = Number(searchParams.get('limit') || 150);
  const filters = parseSnapshotFilters(searchParams);

  try {
    const rows = applySnapshotFilters(await listRunSnapshots(1000, filters.productUrl, 1000), filters);
    const capped = rows.slice(0, Math.min(Math.max(limit, 1), 500));
    const runs = capped
      .map((r) =>
        summarizeRunHistoryRow(
          r.id,
          r.job_id,
          r.product_url,
          r.created_at,
          r.payload_json,
          r.job_status,
          r.error_message,
          r.qa_user_id,
          r.qa_tester_name,
          r.batch_id,
          r.batch_name,
          r.job_created_at,
          r.batch_started_at,
          r.batch_finished_at,
          r.job_updated_at,
        ),
      )
      .filter((r): r is NonNullable<typeof r> => Boolean(r))
      .map(({ payload: _payload, ...rest }) => ({ ...rest, hasPayload: true }));

    const jobCounts = await countJobsByStatus();
    const snapshotCount = await countRunSnapshots();
    const jobsWithoutSnapshot = await countJobsWithoutSnapshot();

    return NextResponse.json({
      configured: true,
      runs,
      count: runs.length,
      diagnostics: {
        snapshotCount,
        jobCounts,
        jobsWithoutSnapshot,
      },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed to load run history';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
