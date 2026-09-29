import { NextResponse } from 'next/server';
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

  await updateJobStatus(
    id,
    'failed',
    'Cancelled in portal — n8n may still be running. Use Refresh sheet when the row updates, or fix the failed node in n8n and RETRY.',
  );

  return NextResponse.json({
    ok: true,
    jobId: id,
    status: 'failed',
  });
}
