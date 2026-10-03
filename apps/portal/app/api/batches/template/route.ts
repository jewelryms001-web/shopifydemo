import { BATCH_MAX_URLS, batchTemplateCsv } from '@/lib/batch-validate';

export const runtime = 'nodejs';

/** CSV template for the Batch tab — header row only; rows 2..31 = up to 30 URLs. */
export function GET() {
  return new Response(batchTemplateCsv(), {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="batch-urls-template-max${BATCH_MAX_URLS}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
