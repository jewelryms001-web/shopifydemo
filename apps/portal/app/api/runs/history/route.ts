import { NextResponse } from 'next/server';
import { listRunSnapshots, postgresConfigured } from '@/lib/jobs-pg';
import { summarizeRunHistoryRow } from '@/lib/run-history';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  if (!postgresConfigured()) {
    return NextResponse.json({
      configured: false,
      runs: [],
      message: 'DATABASE_URL not set — run history lives on Render Postgres after each finished Run.',
    });
  }

  const { searchParams } = new URL(req.url);
  const limit = Number(searchParams.get('limit') || 50);
  const url = searchParams.get('url') || undefined;

  try {
    const rows = await listRunSnapshots(limit, url);
    const runs = rows
      .map((r) =>
        summarizeRunHistoryRow(
          r.id,
          r.job_id,
          r.product_url,
          r.created_at,
          r.payload_json,
          r.job_status,
          r.error_message,
        ),
      )
      .filter((r): r is NonNullable<typeof r> => Boolean(r))
      .map(({ payload: _payload, ...rest }) => ({ ...rest, hasPayload: true }));

    return NextResponse.json({ configured: true, runs, count: runs.length });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed to load run history';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
