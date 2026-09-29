import { getPrisma, postgresConfigured } from './prisma';

export type FeedbackQuestionRow = {
  id: string;
  agendaId: string;
  sortOrder: number;
  prompt: string;
  createdAt: string;
};

export type FeedbackAgendaRow = {
  id: string;
  name: string;
  publicToken: string;
  scheduledAt: string | null;
  createdAt: string;
  updatedAt: string;
  questions: FeedbackQuestionRow[];
  submissionCount: number;
  questionAverages: { questionId: string; average: number | null; count: number }[];
};

function mapQuestion(q: {
  id: string;
  agenda_id: string;
  sort_order: number;
  prompt: string;
  created_at: Date;
}): FeedbackQuestionRow {
  return {
    id: q.id,
    agendaId: q.agenda_id,
    sortOrder: q.sort_order,
    prompt: q.prompt,
    createdAt: q.created_at.toISOString(),
  };
}

export { postgresConfigured as feedbackDbConfigured };

export function requireFeedbackDb() {
  const prisma = getPrisma();
  if (!prisma) throw new Error('DATABASE_URL not set — feedback requires Postgres on Render');
  return prisma;
}

export async function listFeedbackAgendas(): Promise<FeedbackAgendaRow[]> {
  const prisma = requireFeedbackDb();
  const rows = await prisma.feedbackAgenda.findMany({
    orderBy: { created_at: 'desc' },
    include: {
      questions: { orderBy: { sort_order: 'asc' } },
      _count: { select: { submissions: true } },
    },
  });
  const stats = await aggregateAverages(
    rows.flatMap((a) => a.questions.map((q) => q.id)),
  );
  return rows.map((a) => ({
    id: a.id,
    name: a.name,
    publicToken: a.public_token,
    scheduledAt: a.scheduled_at?.toISOString() ?? null,
    createdAt: a.created_at.toISOString(),
    updatedAt: a.updated_at.toISOString(),
    questions: a.questions.map(mapQuestion),
    submissionCount: a._count.submissions,
    questionAverages: a.questions.map((q) => stats[q.id] ?? { questionId: q.id, average: null, count: 0 }),
  }));
}

async function aggregateAverages(questionIds: string[]) {
  const prisma = requireFeedbackDb();
  const out: Record<string, { questionId: string; average: number | null; count: number }> = {};
  if (questionIds.length === 0) return out;
  const grouped = await prisma.feedbackScore.groupBy({
    by: ['question_id'],
    where: { question_id: { in: questionIds } },
    _avg: { score: true },
    _count: { score: true },
  });
  for (const g of grouped) {
    out[g.question_id] = {
      questionId: g.question_id,
      average: g._avg.score != null ? Math.round(g._avg.score * 10) / 10 : null,
      count: g._count.score,
    };
  }
  return out;
}

export async function getFeedbackAgendaById(id: string): Promise<FeedbackAgendaRow | null> {
  const prisma = requireFeedbackDb();
  const a = await prisma.feedbackAgenda.findUnique({
    where: { id },
    include: {
      questions: { orderBy: { sort_order: 'asc' } },
      _count: { select: { submissions: true } },
    },
  });
  if (!a) return null;
  const stats = await aggregateAverages(a.questions.map((q) => q.id));
  return {
    id: a.id,
    name: a.name,
    publicToken: a.public_token,
    scheduledAt: a.scheduled_at?.toISOString() ?? null,
    createdAt: a.created_at.toISOString(),
    updatedAt: a.updated_at.toISOString(),
    questions: a.questions.map(mapQuestion),
    submissionCount: a._count.submissions,
    questionAverages: a.questions.map((q) => stats[q.id] ?? { questionId: q.id, average: null, count: 0 }),
  };
}

export async function getFeedbackAgendaByToken(token: string) {
  const prisma = requireFeedbackDb();
  const a = await prisma.feedbackAgenda.findUnique({
    where: { public_token: token },
    include: { questions: { orderBy: { sort_order: 'asc' } } },
  });
  if (!a) return null;
  return {
    id: a.id,
    name: a.name,
    scheduledAt: a.scheduled_at?.toISOString() ?? null,
    questions: a.questions.map(mapQuestion),
  };
}

export async function createFeedbackAgenda(input: {
  name: string;
  scheduledAt?: string | null;
  questionPrompts: string[];
}) {
  const prisma = requireFeedbackDb();
  const id = crypto.randomUUID();
  const publicToken = crypto.randomUUID().replace(/-/g, '');
  const scheduled =
    input.scheduledAt && input.scheduledAt.trim()
      ? new Date(input.scheduledAt)
      : null;
  if (scheduled && Number.isNaN(scheduled.getTime())) {
    throw new Error('Invalid scheduled date/time');
  }
  await prisma.feedbackAgenda.create({
    data: {
      id,
      name: input.name.trim(),
      public_token: publicToken,
      scheduled_at: scheduled,
      questions: {
        create: input.questionPrompts.map((prompt, i) => ({
          id: crypto.randomUUID(),
          sort_order: i,
          prompt: prompt.trim(),
        })),
      },
    },
  });
  return getFeedbackAgendaById(id);
}

export async function updateFeedbackAgenda(
  id: string,
  patch: { name?: string; scheduledAt?: string | null },
) {
  const prisma = requireFeedbackDb();
  const data: { name?: string; scheduled_at?: Date | null } = {};
  if (patch.name !== undefined) data.name = patch.name.trim();
  if (patch.scheduledAt !== undefined) {
    if (patch.scheduledAt === null || patch.scheduledAt === '') {
      data.scheduled_at = null;
    } else {
      const d = new Date(patch.scheduledAt);
      if (Number.isNaN(d.getTime())) throw new Error('Invalid scheduled date/time');
      data.scheduled_at = d;
    }
  }
  await prisma.feedbackAgenda.update({ where: { id }, data });
  return getFeedbackAgendaById(id);
}

export async function deleteFeedbackAgenda(id: string) {
  const prisma = requireFeedbackDb();
  await prisma.feedbackAgenda.delete({ where: { id } });
}

export async function addFeedbackQuestion(agendaId: string, prompt: string, sortOrder?: number) {
  const prisma = requireFeedbackDb();
  let order = sortOrder;
  if (order === undefined) {
    const max = await prisma.feedbackQuestion.aggregate({
      where: { agenda_id: agendaId },
      _max: { sort_order: true },
    });
    order = (max._max.sort_order ?? -1) + 1;
  }
  const id = crypto.randomUUID();
  await prisma.feedbackQuestion.create({
    data: { id, agenda_id: agendaId, prompt: prompt.trim(), sort_order: order },
  });
  return id;
}

export async function updateFeedbackQuestion(
  id: string,
  patch: { prompt?: string; sortOrder?: number },
) {
  const prisma = requireFeedbackDb();
  const data: { prompt?: string; sort_order?: number } = {};
  if (patch.prompt !== undefined) data.prompt = patch.prompt.trim();
  if (patch.sortOrder !== undefined) data.sort_order = patch.sortOrder;
  await prisma.feedbackQuestion.update({ where: { id }, data });
}

export async function deleteFeedbackQuestion(id: string) {
  const prisma = requireFeedbackDb();
  await prisma.feedbackQuestion.delete({ where: { id } });
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export async function submitFeedbackScores(
  publicToken: string,
  scores: Record<string, number>,
  identity: {
    anonymous?: boolean;
    name?: string | null;
    email?: string | null;
  },
) {
  const prisma = requireFeedbackDb();
  const agenda = await prisma.feedbackAgenda.findUnique({
    where: { public_token: publicToken },
    include: { questions: true },
  });
  if (!agenda) throw new Error('Feedback link not found');
  const questionIds = new Set(agenda.questions.map((q) => q.id));
  for (const q of agenda.questions) {
    const raw = scores[q.id];
    if (raw === undefined || raw === null) {
      throw new Error('Please answer every question (1–10).');
    }
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 1 || n > 10) {
      throw new Error('Each score must be a whole number from 1 to 10.');
    }
  }
  for (const key of Object.keys(scores)) {
    if (!questionIds.has(key)) {
      throw new Error('Unknown question in submission.');
    }
  }

  const anonymous = Boolean(identity.anonymous);
  const name = String(identity.name || '').trim();
  const email = String(identity.email || '').trim();
  if (!anonymous) {
    if (!name) throw new Error('Please enter your name or use Submit anonymously.');
    if (!email || !isValidEmail(email)) {
      throw new Error('Please enter a valid email or use Submit anonymously.');
    }
  }

  const submissionId = crypto.randomUUID();
  await prisma.feedbackSubmission.create({
    data: {
      id: submissionId,
      agenda_id: agenda.id,
      respondent_label: anonymous ? null : name,
      respondent_email: anonymous ? null : email,
      is_anonymous: anonymous,
      scores: {
        create: agenda.questions.map((q) => ({
          id: crypto.randomUUID(),
          question_id: q.id,
          score: Number(scores[q.id]),
        })),
      },
    },
  });
  return { submissionId };
}
