import { NextResponse } from 'next/server';
import { cancelBatchRemaining } from '@/lib/batches-pg';
import { postgresConfigured } from '@/lib/prisma';
import { isQaAuthFailure, requireQaSession } from '@/lib/require-qa-session';

export const runtime = 'nodejs';

type Params = { params: Promise<{ id: string }> };

/** Skip pending items and stop portal tracking on in-flight jobs (n8n may still run). */
export async function POST(_req: Request, { params }: Params) {
  const auth = await requireQaSession();
  if (isQaAuthFailure(auth)) return auth;
  if (!postgresConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL not set' }, { status: 503 });
  }
  const { id } = await params;
  try {
    await cancelBatchRemaining(id);
    return NextResponse.json({ ok: true, batchId: id });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed to cancel batch';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}