import { NextResponse } from 'next/server';
import {
  addFeedbackQuestion,
  feedbackDbConfigured,
  getFeedbackAgendaById,
} from '@/lib/feedback-pg';

export const runtime = 'nodejs';

type Params = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Params) {
  if (!feedbackDbConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL not set' }, { status: 503 });
  }
  const { id: agendaId } = await params;
  let body: { prompt?: string; sortOrder?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const prompt = String(body.prompt || '').trim();
  if (!prompt) {
    return NextResponse.json({ error: 'Question text is required' }, { status: 400 });
  }
  try {
    const agenda = await getFeedbackAgendaById(agendaId);
    if (!agenda) return NextResponse.json({ error: 'Agenda not found' }, { status: 404 });
    const questionId = await addFeedbackQuestion(agendaId, prompt, body.sortOrder);
    const updated = await getFeedbackAgendaById(agendaId);
    return NextResponse.json({ questionId, agenda: updated }, { status: 201 });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed to add question';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
