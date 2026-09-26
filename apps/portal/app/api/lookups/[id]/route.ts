import { NextResponse } from 'next/server';
import { getLookupDatasetRows, saveLookupDatasetRows } from '@/lib/lookup-store';
import { getSessionUserId } from '@/lib/qa-auth';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const qaUserId = await getSessionUserId();
  if (!qaUserId) {
    return NextResponse.json({ error: 'Sign in to view lookup tables.' }, { status: 401 });
  }
  const { id } = await ctx.params;
  const data = await getLookupDatasetRows(id);
  if (!data) return NextResponse.json({ error: 'Unknown dataset' }, { status: 404 });
  return NextResponse.json(data);
}

export async function PUT(req: Request, ctx: Ctx) {
  const qaUserId = await getSessionUserId();
  if (!qaUserId) {
    return NextResponse.json({ error: 'Sign in to edit lookup tables.' }, { status: 401 });
  }
  const { id } = await ctx.params;
  let body: { rows?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  if (body.rows === undefined) {
    return NextResponse.json({ error: 'Body must include rows' }, { status: 400 });
  }
  try {
    await saveLookupDatasetRows(id, body.rows);
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Save failed';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
