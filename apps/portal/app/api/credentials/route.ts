import { NextResponse } from 'next/server';
import { getCredentials, setCredentialConnected } from '@/lib/db';

export const runtime = 'nodejs';

export async function GET() {
  const rows = getCredentials();
  return NextResponse.json({
    credentials: rows.map((c) => ({
      id: c.id,
      label: c.label,
      connected: Boolean(c.connected),
    })),
  });
}

export async function PATCH(request: Request) {
  const body = await request.json();
  const { id, connected } = body as { id?: string; connected?: boolean };
  if (!id || typeof connected !== 'boolean') {
    return NextResponse.json({ error: 'id and connected required' }, { status: 400 });
  }
  setCredentialConnected(id, connected);
  return NextResponse.json({ ok: true });
}
