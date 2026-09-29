import { NextResponse } from 'next/server';
import { feedbackDbConfigured, submitFeedbackScores } from '@/lib/feedback-pg';

export const runtime = 'nodejs';

type Params = { params: Promise<{ token: string }> };

export async function POST(req: Request, { params }: Params) {
  if (!feedbackDbConfigured()) {
    return NextResponse.json({ error: 'Feedback is not configured' }, { status: 503 });
  }
  const { token } = await params;
  let body: {
    scores?: Record<string, number>;
    anonymous?: boolean;
    name?: string;
    email?: string;
    /** @deprecated use name */
    respondentLabel?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  if (!body.scores || typeof body.scores !== 'object') {
    return NextResponse.json({ error: 'scores object is required' }, { status: 400 });
  }
  try {
    const result = await submitFeedbackScores(token, body.scores, {
      anonymous: body.anonymous,
      name: body.name ?? body.respondentLabel,
      email: body.email,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Submit failed';
    const status = message.includes('not found') ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
