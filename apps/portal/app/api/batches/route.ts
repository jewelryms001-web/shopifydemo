import { NextResponse } from 'next/server';
import { dispatchBatchToN8n } from '@/lib/batch-dispatch';
import { runBatchPreflight } from '@/lib/batch-preflight';
import type { BatchUploadBody } from '@/lib/batch-request';
import { createBatchFromReport, listBatches } from '@/lib/batches-pg';
import { getIntegrationMode } from '@/lib/integration';
import { postgresConfigured } from '@/lib/prisma';
import { isQaAuthFailure, requireQaSession } from '@/lib/require-qa-session';

export const runtime = 'nodejs';
export const maxDuration = 300;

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
 * Re-validates server-side (the report from /validate is never trusted), saves the batch, then
 * starts Will-run URLs toward n8n (sheet prep + webhook), respecting batch concurrency_limit.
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

  try {
    // Peeks are cached in-process for 10 min, so a Save right after Check does not re-fetch pages.
    const { report, source, error } = await runBatchPreflight(body);
    if (error && report.rows.length === 0) {
      return NextResponse.json({ error }, { status: 400 });
    }
    if (!report.ok) {
      return NextResponse.json(
        { error: report.blockingErrors[0] || 'Batch failed validation', report },
        { status: 422 },
      );
    }
    const name =
      String(body.name || '').trim().slice(0, 120) ||
      `Batch ${new Date().toISOString().slice(0, 16).replace('T', ' ')} (${report.counts.willRun} URLs)`;
    const batchMode =
      body.mode === 'full' ? 'full' : body.mode === 'quick' || source === 'paste' ? 'quick' : 'full';
    const batch = await createBatchFromReport({
      name,
      source,
      rows: report.rows,
      createdByQaUserId: auth,
      batchMode,
      concurrencyLimit: body.concurrencyLimit,
    });
    const dispatch =
      getIntegrationMode() === 'n8n' && report.counts.willRun > 0
        ? await dispatchBatchToN8n(batch.id, auth)
        : { started: [], failed: [], skippedReason: 'n8n not connected' as const };
    return NextResponse.json({ batch, report, dispatch }, { status: 201 });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed to save batch';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
