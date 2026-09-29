import { NextResponse } from 'next/server';
import { DEFAULT_FEEDBACK_QUESTIONS } from '@/lib/feedback-defaults';
import {
  createFeedbackAgenda,
  feedbackDbConfigured,
  listFeedbackAgendas,
} from '@/lib/feedback-pg';

export const runtime = 'nodejs';

export async function GET() {
  if (!feedbackDbConfigured()) {
    return NextResponse.json(
      { error: 'DATABASE_URL not set — feedback requires Postgres' },
      { status: 503 },
    );
  }
  try {
    const agendas = await listFeedbackAgendas();
    return NextResponse.json({ agendas });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed to load feedback agendas';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  if (!feedbackDbConfigured()) {
    return NextResponse.json(
      { error: 'DATABASE_URL not set — feedback requires Postgres' },
      { status: 503 },
    );
  }
  let body: {
    name?: string;
    scheduledAt?: string | null;
    useDefaultQuestions?: boolean;
    questions?: string[];
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const name = String(body.name || '').trim();
  if (!name) {
    return NextResponse.json({ error: 'Agenda name is required' }, { status: 400 });
  }
  let questionPrompts: string[] = [];
  if (Array.isArray(body.questions) && body.questions.length > 0) {
    questionPrompts = body.questions.map((q) => String(q).trim()).filter(Boolean);
  } else if (body.useDefaultQuestions !== false) {
    questionPrompts = [...DEFAULT_FEEDBACK_QUESTIONS];
  }
  if (questionPrompts.length === 0) {
    return NextResponse.json(
      { error: 'Add at least one question or use default questions' },
      { status: 400 },
    );
  }
  try {
    const agenda = await createFeedbackAgenda({
      name,
      scheduledAt: body.scheduledAt,
      questionPrompts,
    });
    return NextResponse.json({ agenda }, { status: 201 });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed to create agenda';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
