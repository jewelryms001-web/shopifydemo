import { NextResponse } from 'next/server';
import { syncBatchProgress } from '@/lib/batch-sync';
import { deleteBatch, getBatchWithItems } from '@/lib/batches-pg';
import { postgresConfigured } from '@/lib/prisma';
import { isQaAuthFailure, requireQaSession } from '@/lib/require-qa-session';

export const runtime = 'nodejs';

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const auth = await requireQaSession();
  if (isQaAuthFailure(auth)) return auth;
  if (!postgresConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL not set' }, { status: 503 });
  }
  const { id } = await params;
  try {
    const data = (await syncBatchProgress(id)) ?? (await getBatchWithItems(id));
    if (!data) return NextResponse.json({ error: 'Batch not found' }, { status: 404 });
    return NextResponse.json(data);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed to load batch';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  const auth = await requireQaSession();
  if (isQaAuthFailure(auth)) return auth;
  if (!postgresConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL not set' }, { status: 503 });
  }
  const { id } = await params;
  try {
    const ok = await deleteBatch(id);
    if (!ok) return NextResponse.json({ error: 'Batch not found' }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed to delete batch';
    return NextResponse.json({ error: message }, { status: 409 });
  }
}
