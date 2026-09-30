import { NextResponse } from 'next/server';
import { findSheetRowByUrl, sheetsConfigured } from '@/lib/google-sheets';
import { finalizeJobFromSheetRow, isPortalCancelledJob } from '@/lib/job-sheet-finalize';
import { listJobsWithoutSnapshot, postgresConfigured } from '@/lib/jobs-pg';
import { isQaAuthFailure, requireQaSession } from '@/lib/require-qa-session';
import {
  sheetRowOutcomeForJob,
  sheetRowQaFailureMessage,
} from '@/lib/sheet-to-product';

export const runtime = 'nodejs';

/** History repair — create missing Postgres snapshots from live sheet rows. */
export async function POST(req: Request) {
  const auth = await requireQaSession();
  if (isQaAuthFailure(auth)) return auth;

  if (!postgresConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL not set' }, { status: 503 });
  }
  if (!sheetsConfigured()) {
    return NextResponse.json(
      { error: 'Google Sheets not configured on portal — cannot backfill from sheet' },
      { status: 503 },
    );
  }

  let body: { limit?: number };
  try {
    body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
  } catch {
    body = {};
  }
  const limit = Math.min(Math.max(Number(body.limit) || 25, 1), 50);

  const jobs = await listJobsWithoutSnapshot(limit);
  let backfilled = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const job of jobs) {
    if (isPortalCancelledJob(job)) {
      skipped += 1;
      continue;
    }
    try {
      const row = await findSheetRowByUrl(job.product_url);
      if (!row) {
        skipped += 1;
        continue;
      }
      const outcome = sheetRowOutcomeForJob(row, job.sheet_baseline_fp);
      if (outcome === 'success') {
        await finalizeJobFromSheetRow(job.id, job.product_url, row, 'complete');
        backfilled += 1;
        continue;
      }
      if (outcome === 'qa_failed') {
        const message = sheetRowQaFailureMessage(row);
        await finalizeJobFromSheetRow(job.id, job.product_url, row, 'failed', message);
        backfilled += 1;
        continue;
      }
      skipped += 1;
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Backfill failed';
      errors.push(`${job.product_url.slice(0, 60)}…: ${msg}`);
    }
  }

  return NextResponse.json({
    ok: true,
    scanned: jobs.length,
    backfilled,
    skipped,
    errors: errors.slice(0, 10),
  });
}
