import { NextResponse } from 'next/server';
import { computeRunAnalytics } from '@/lib/compute-run-analytics';
import {
  countJobsByStatus,
  countJobsWithoutSnapshot,
  countRunSnapshots,
  listRunSnapshots,
  postgresConfigured,
} from '@/lib/jobs-pg';
import { isQaAuthFailure, requireQaSession } from '@/lib/require-qa-session';
import { emptyAnalytics } from '@/lib/run-history';
import {
  applySnapshotFilters,
  collectFilterOptions,
  parseAnalyticsLimit,
  parseSnapshotFilters,
} from '@/lib/snapshot-filters';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const auth = await requireQaSession();
  if (isQaAuthFailure(auth)) return auth;

  if (!postgresConfigured()) {
    return NextResponse.json({
      configured: false,
      analytics: emptyAnalytics(),
      message: 'DATABASE_URL not set on portal — analytics appear after Render Postgres is linked.',
    });
  }

  const { searchParams } = new URL(req.url);
  const limit = parseAnalyticsLimit(searchParams.get('limit'));
  const filters = parseSnapshotFilters(searchParams);

  try {
    const fetched = await listRunSnapshots(1000, undefined, 1000);
    const filterOptions = collectFilterOptions(fetched);
    const filtered = applySnapshotFilters(fetched, filters).slice(0, limit);
    const jobCounts = await countJobsByStatus();
    const analytics = computeRunAnalytics(filtered, jobCounts);
    return NextResponse.json({
      configured: true,
      analytics,
      sampleSize: filtered.length,
      fetchPoolSize: fetched.length,
      limit,
      filters,
      filterOptions,
      diagnostics: {
        snapshotCount: await countRunSnapshots(),
        jobCounts: jobCounts,
        jobsWithoutSnapshot: await countJobsWithoutSnapshot(),
      },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Analytics failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
