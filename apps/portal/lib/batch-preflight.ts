import { rerunRowSet, rowsFromUploadBody, type BatchUploadBody } from './batch-request';
import {
  applyPeeksToReport,
  batchMaxUrlsForRequest,
  rowsToPeek,
  validateBatchRows,
  type BatchValidationReport,
} from './batch-validate';
import { reconcileTerminalJobsForUrls } from './batch-reconcile-jobs';
import { lookupLiveUrls } from './batches-pg';
import { peekMany, type ProductPeek } from './product-peek';
import { postgresConfigured } from './prisma';

export type BatchPreflight = {
  report: BatchValidationReport;
  source: 'csv' | 'paste' | 'json';
  dbChecked: boolean;
  /** sourceRow → peek (also embedded on each row). */
  peeks: Map<number, ProductPeek>;
  error?: string;
};

/**
 * Shared by `POST /api/batches/validate` and `POST /api/batches`: parse → pure validate → DB facts →
 * page peek for runnable rows → audience resolution. Fail-soft: peek problems never fail the request.
 */
export async function runBatchPreflight(
  body: BatchUploadBody,
  opts: { deadlineMs?: number; concurrency?: number } = {},
): Promise<BatchPreflight> {
  const recheck = Boolean(body.recheck);
  const { rows, source, error } = rowsFromUploadBody(body);
  const peeks = new Map<number, ProductPeek>();
  if (error && rows.length === 0) {
    return { report: validateBatchRows([], { running: new Set(), done: new Map() }), source, dbChecked: false, peeks, error };
  }

  const dbChecked = postgresConfigured();
  if (dbChecked && rows.length > 0) {
    await reconcileTerminalJobsForUrls(rows.map((r) => r.url));
  }
  const live = dbChecked
    ? await lookupLiveUrls(rows.map((r) => r.url))
    : { running: new Set<string>(), done: new Map() };
  const maxUrls = batchMaxUrlsForRequest(body.mode, source);
  let report = validateBatchRows(rows, live, { maxUrls, rerunRows: rerunRowSet(body) });

  if (body.peek !== false && report.blockingErrors.every((e) => e.startsWith('Nothing to run'))) {
    const targets = rowsToPeek(report);
    if (targets.length > 0) {
      const results = await peekMany(
        targets.map((r) => ({
          key: String(r.sourceRow),
          url: r.normalizedUrl || r.url,
          opts: {
            audienceOverride: r.audienceOverride === 'unisex' ? null : r.audienceOverride,
            titleHint: r.titleHint,
          },
        })),
        {
          concurrency: opts.concurrency ?? 6,
          deadlineMs: recheck ? 12_000 : opts.deadlineMs ?? 40_000,
        },
      );
      for (const [k, v] of results) peeks.set(Number(k), v);
      report = applyPeeksToReport(report, peeks);
    }
  }
  return { report, source, dbChecked, peeks };
}
