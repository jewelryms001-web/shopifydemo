import { NextResponse } from 'next/server';
import {
  deleteFeedbackAgenda,
  feedbackDbConfigured,
  getFeedbackAgendaById,
  updateFeedbackAgenda,
} from '@/lib/feedback-pg';

export const runtime = 'nodejs';

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  if (!feedbackDbConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL not set' }, { status: 503 });
  }
  const { id } = await params;
  try {
    const agenda = await getFeedbackAgendaById(id);
    if (!agenda) return NextResponse.json({ error: 'Agenda not found' }, { status: 404 });
    return NextResponse.json({ agenda });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed to load agenda';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: Request, { params }: Params) {
  if (!feedbackDbConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL not set' }, { status: 503 });
  }
  const { id } = await params;
  let body: { name?: string; scheduledAt?: string | null };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  try {
    const agenda = await updateFeedbackAgenda(id, body);
    if (!agenda) return NextResponse.json({ error: 'Agenda not found' }, { status: 404 });
    return NextResponse.json({ agenda });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed to update agenda';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  if (!feedbackDbConfigured()) {
    return NextResponse.json({ error: 'DATABASE_URL not set' }, { status: 503 });
  }
  const { id } = await params;
  try {
    const existing = await getFeedbackAgendaById(id);
    if (!existing) return NextResponse.json({ error: 'Agenda not found' }, { status: 404 });
    await deleteFeedbackAgenda(id);
    return NextResponse.json({ deleted: true, id });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed to delete agenda';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
