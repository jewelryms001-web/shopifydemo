import { NextResponse } from 'next/server';
import { prepareSheetRowForProductUrl } from '@/lib/google-sheets';
import { createJob, updateJobStatus } from '@/lib/jobs-pg';
import { getIntegrationMode } from '@/lib/integration';
import { triggerN8nProductUrl } from '@/lib/n8n-webhook';
import { processProductFromUrl } from '@/lib/process-product';
import { insertProduct } from '@/lib/db';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(req: Request) {
  let body: { url?: string };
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
    const job = await createJob(url);
    await prepareSheetRowForProductUrl(url);
    await triggerN8nProductUrl(url, job.id);
    await updateJobStatus(job.id, 'running');
    return NextResponse.json({
      mode: 'n8n',
      jobId: job.id,
      status: 'running',
      productUrl: url,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed to start job';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
