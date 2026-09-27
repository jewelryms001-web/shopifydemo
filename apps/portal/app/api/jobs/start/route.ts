import { NextResponse } from 'next/server';
import { findSheetRowByUrl, prepareSheetRowForProductUrl } from '@/lib/google-sheets';
import { getSessionUserId } from '@/lib/qa-auth';
import { createJob, updateJobSheetBaseline, updateJobStatus } from '@/lib/jobs-pg';
import { sheetRowFingerprint } from '@/lib/sheet-to-product';
import { getIntegrationMode } from '@/lib/integration';
import {
  n8nExecutionsDashboardUrl,
  triggerN8nProductUrl,
} from '@/lib/n8n-webhook';
import { detectGenderFromUrl, parseAudienceGender } from '@/lib/audience-gender';
import { processProductFromUrl } from '@/lib/process-product';
import { insertProduct } from '@/lib/db';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(req: Request) {
  let body: {
    url?: string;
    audienceGender?: string;
    competitorTitle?: string;
    competitorDescription?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const url = String(body.url || '').trim();
  if (!url.startsWith('http')) {
    return NextResponse.json({ error: 'Paste a valid product URL (https://…)' }, { status: 400 });
  }

  if (getIntegrationMode() === 'demo') {
    const product = await processProductFromUrl(url);
    const id = insertProduct(product);
    return NextResponse.json({ mode: 'demo', product, id });
  }

  try {
    const qaUserId = await getSessionUserId();
    if (!qaUserId) {
      return NextResponse.json(
        { error: 'Sign in as a QA tester before running the pipeline.' },
        { status: 401 },
      );
    }
    const manualAudience = parseAudienceGender(body.audienceGender);
    const detectedAudience = detectGenderFromUrl(url);
    const audienceGender = manualAudience ?? detectedAudience;
    if (!audienceGender) {
      return NextResponse.json(
        {
          error:
            'This URL has no /men/, /women/, or /kids/ path. Choose Men, Women, or Kids on the Product tab before Run.',
        },
        { status: 400 },
      );
    }

    const job = await createJob(url, qaUserId);
    await prepareSheetRowForProductUrl(url, {
      audienceGender,
      competitorTitle: String(body.competitorTitle || '').trim() || undefined,
      competitorDescription: String(body.competitorDescription || '').trim() || undefined,
    });
    const baselineRow = await findSheetRowByUrl(url);
    if (baselineRow) {
      await updateJobSheetBaseline(job.id, sheetRowFingerprint(baselineRow));
    }
    const { sentAt: webhookSentAt } = await triggerN8nProductUrl(url, job.id);
    await updateJobStatus(job.id, 'running');
    return NextResponse.json({
      mode: 'n8n',
      jobId: job.id,
      status: 'running',
      productUrl: url,
      webhookSentAt,
      n8nExecutionsUrl: n8nExecutionsDashboardUrl(),
      note: 'Portal cannot stream n8n live — open Executions in n8n. If Google Sheets trigger is active, each Run may start ~2 executions.',
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed to start job';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
