import { NextResponse } from 'next/server';
import { computeRunAnalytics } from '@/lib/compute-run-analytics';
import { countJobsByStatus, listRunSnapshots, postgresConfigured } from '@/lib/jobs-pg';
import { emptyAnalytics } from '@/lib/run-history';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  if (!postgresConfigured()) {
    return NextResponse.json({
      configured: false,
      analytics: emptyAnalytics(),
      message: 'DATABASE_URL not set on portal — analytics appear after Render Postgres is linked.',
    });
  }

  const { searchParams } = new URL(req.url);
  const limit = Number(searchParams.get('limit') || 500);

  try {
    const rows = await listRunSnapshots(Math.min(limit, 1000));
    const jobCounts = await countJobsByStatus();
    const analytics = computeRunAnalytics(rows, jobCounts);
    return NextResponse.json({ configured: true, analytics, sampleSize: rows.length });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Analytics failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
