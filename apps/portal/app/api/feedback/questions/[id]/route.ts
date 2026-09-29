import { NextResponse } from 'next/server';
import {
  deleteFeedbackQuestion,
  feedbackDbConfigured,
  requireFeedbackDb,
  updateFeedbackQuestion,
} from '@/lib/feedback-pg';

export const runtime = 'nodejs';

type Params = { params: Promise<{ id: string }> };

async function agendaIdForQuestion(questionId: string) {
  const prisma = requireFeedbackDb();
  const q = await prisma.feedbackQuestion.findUnique({
    where: { id: questionId },
    select: { agenda_id: true },
  });
  return q?.agenda_id ?? null;
}

export async function PATCH(req: Request, { params }: Params) {
  if (!feedbackDbConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL not set' }, { status: 503 });
  }
  const { id } = await params;
  let body: { prompt?: string; sortOrder?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  if (body.prompt !== undefined && !String(body.prompt).trim()) {
    return NextResponse.json({ error: 'Question text cannot be empty' }, { status: 400 });
  }
  try {
    const agendaId = await agendaIdForQuestion(id);
    if (!agendaId) return NextResponse.json({ error: 'Question not found' }, { status: 404 });
    await updateFeedbackQuestion(id, body);
    const { getFeedbackAgendaById } = await import('@/lib/feedback-pg');
    const agenda = await getFeedbackAgendaById(agendaId);
    return NextResponse.json({ agenda });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed to update question';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  if (!feedbackDbConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL not set' }, { status: 503 });
  }
  const { id } = await params;
  try {
    const agendaId = await agendaIdForQuestion(id);
    if (!agendaId) return NextResponse.json({ error: 'Question not found' }, { status: 404 });
    await deleteFeedbackQuestion(id);
    const { getFeedbackAgendaById } = await import('@/lib/feedback-pg');
    const agenda = await getFeedbackAgendaById(agendaId);
    return NextResponse.json({ agenda });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed to delete question';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
