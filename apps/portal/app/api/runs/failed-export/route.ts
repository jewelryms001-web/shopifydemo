import { NextResponse } from 'next/server';
import {
  buildFailedRunsExport,
  failedRunsClusterSummaryText,
  failedRunsExportToCsv,
  failedRunsExportToTsv,
} from '@/lib/failed-runs-export';
import { countRunSnapshots, listRunSnapshotsBulk, postgresConfigured } from '@/lib/jobs-pg';
import { isQaAuthFailure, requireQaSession } from '@/lib/require-qa-session';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const auth = await requireQaSession();
  if (isQaAuthFailure(auth)) return auth;

  if (!postgresConfigured()) {
    return NextResponse.json({
      configured: false,
      message: 'DATABASE_URL not set — failure export needs Postgres run history.',
      export: null,
    });
  }

  const { searchParams } = new URL(req.url);
  const format = (searchParams.get('format') || 'json').toLowerCase();
  const maxRows = Math.min(Math.max(Number(searchParams.get('maxRows') || 3000), 100), 5000);

  try {
    const [rows, totalSnapshotsInDb] = await Promise.all([
      listRunSnapshotsBulk(maxRows),
      countRunSnapshots(),
    ]);
    const exportData = buildFailedRunsExport(rows);

    if (format === 'tsv') {
      return new NextResponse(failedRunsExportToTsv(exportData), {
        headers: {
          'Content-Type': 'text/tab-separated-values; charset=utf-8',
          'Content-Disposition': `attachment; filename="failed-runs-${exportData.exportedAt.slice(0, 10)}.tsv"`,
        },
      });
    }

    if (format === 'csv') {
      return new NextResponse(failedRunsExportToCsv(exportData), {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="failed-runs-${exportData.exportedAt.slice(0, 10)}.csv"`,
        },
      });
    }

    if (format === 'summary' || format === 'text') {
      return new NextResponse(failedRunsClusterSummaryText(exportData), {
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }

    return NextResponse.json({
      configured: true,
      export: exportData,
      meta: {
        totalSnapshotsInDb,
        snapshotsFetched: rows.length,
        fetchLimit: maxRows,
        historyWindowCapped: rows.length >= maxRows,
      },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed to build export';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}