import { NextResponse } from 'next/server';
import { markBatchItemForJobTerminal } from '@/lib/batch-item-terminal';
import { refreshBatchCountsForJob } from '@/lib/batches-pg';
import { getJob, updateJobStatus } from '@/lib/jobs-pg';

export const runtime = 'nodejs';

type Params = { params: Promise<{ id: string }> };

/** Portal-only: stop waiting on sheet poll. Does not stop n8n execution. */
export async function POST(_req: Request, { params }: Params) {
  const { id } = await params;
  const job = await getJob(id);
  if (!job) {
    return NextResponse.json({ error: 'Job not found' }, { status: 404 });
  }
  if (job.status === 'complete') {
    return NextResponse.json({ error: 'Run already finished' }, { status: 400 });
  }
  if (job.status === 'failed' && job.error_message?.includes('Cancelled in portal')) {
    return NextResponse.json({ ok: true, jobId: id, status: 'failed' });
  }

  const message =
    'Cancelled in portal — the engine may still be running. Use Refresh sheet when the row updates, then RETRY if needed.';
  await updateJobStatus(id, 'failed', message);
  await markBatchItemForJobTerminal(id, 'failed', message);
  await refreshBatchCountsForJob(id).catch(() => undefined);

  return NextResponse.json({
    ok: true,
    jobId: id,
    status: 'failed',
  });
}
