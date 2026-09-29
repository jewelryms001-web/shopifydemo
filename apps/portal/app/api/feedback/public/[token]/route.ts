import { NextResponse } from 'next/server';
import { feedbackDbConfigured, getFeedbackAgendaByToken } from '@/lib/feedback-pg';

export const runtime = 'nodejs';

type Params = { params: Promise<{ token: string }> };

export async function GET(_req: Request, { params }: Params) {
  if (!feedbackDbConfigured()) {
    return NextResponse.json({ error: 'Feedback is not configured' }, { status: 503 });
  }
  const { token } = await params;
  try {
    const agenda = await getFeedbackAgendaByToken(token);
    if (!agenda) return NextResponse.json({ error: 'Link not found' }, { status: 404 });
    return NextResponse.json({ agenda });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed to load survey';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
