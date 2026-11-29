import { getPrisma } from './prisma';
import type { JobStatus } from './jobs-pg';

/** Keep batch_items in sync when a linked product_job reaches a terminal state. */
export async function markBatchItemForJobTerminal(
  jobId: string,
  jobStatus: JobStatus,
  errorMessage?: string | null,
) {
  const prisma = getPrisma();
  if (!prisma) return;
  const job = await prisma.productJob.findUnique({
    where: { id: jobId },
    select: { batch_item_id: true },
  });
  if (!job?.batch_item_id) return;
  const terminal = jobStatus === 'complete' || jobStatus === 'failed';
  if (!terminal) return;
  await prisma.batchItem.updateMany({
    where: {
      id: job.batch_item_id,
      status: { in: ['pending', 'queued', 'running'] },
    },
    data: {
      status: jobStatus === 'complete' ? 'complete' : 'failed',
      error_message: errorMessage ?? null,
      finished_at: new Date(),
    },
  });
}