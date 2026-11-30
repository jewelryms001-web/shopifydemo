import { findSheetRowByUrl, sheetsConfigured } from './google-sheets';
import { finalizeJobFromSheetRow } from './job-sheet-finalize';
import { getLatestJobForProductUrl } from './jobs-pg';
import { getPrisma } from './prisma';
import { sheetRowOutcomeForJob, sheetRowQaFailureMessage } from './sheet-to-product';

/**
 * If the latest Postgres job is still queued/running but the sheet already shows QA fail or
 * DONE, finalize the job so Check URLs does not block forever on "already running".
 */
export async function reconcileTerminalJobsForUrls(urls: string[]): Promise<number> {
  if (!sheetsConfigured()) return 0;
  const prisma = getPrisma();
  if (!prisma) return 0;

  let fixed = 0;
  for (const url of urls) {
    try {
      const job = await getLatestJobForProductUrl(url);
      if (!job || (job.status !== 'running' && job.status !== 'queued')) continue;
      const row = await findSheetRowByUrl(url);
      if (!row) continue;
      const outcome = sheetRowOutcomeForJob(row, job.sheet_baseline_fp);
      if (outcome === 'running') continue;
      const message = outcome === 'qa_failed' ? sheetRowQaFailureMessage(row) : null;
      await finalizeJobFromSheetRow(
        job.id,
        job.product_url,
        row,
        outcome === 'success' ? 'complete' : 'failed',
        message,
      );
      await prisma.batchItem.updateMany({
        where: {
          job: { id: job.id },
          status: { in: ['pending', 'queued', 'running'] },
        },
        data: {
          status: outcome === 'success' ? 'complete' : 'failed',
          error_message: message,
          finished_at: new Date(),
        },
      });
      fixed += 1;
    } catch (e) {
      console.error('[reconcileTerminalJobsForUrls]', url, e);
    }
  }
  return fixed;
}