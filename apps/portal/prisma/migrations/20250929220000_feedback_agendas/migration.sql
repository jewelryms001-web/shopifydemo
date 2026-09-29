-- Feedback agendas, questions, and 1–10 public survey responses

CREATE TABLE IF NOT EXISTS "feedback_agendas" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "public_token" TEXT NOT NULL,
    "scheduled_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feedback_agendas_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "feedback_agendas_public_token_key" ON "feedback_agendas"("public_token");
CREATE INDEX IF NOT EXISTS "feedback_agendas_created_idx" ON "feedback_agendas"("created_at" DESC);

CREATE TABLE IF NOT EXISTS "feedback_questions" (
    "id" TEXT NOT NULL,
    "agenda_id" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "prompt" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feedback_questions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "feedback_questions_agenda_idx" ON "feedback_questions"("agenda_id");

ALTER TABLE "feedback_questions"
ADD CONSTRAINT "feedback_questions_agenda_id_fkey"
FOREIGN KEY ("agenda_id") REFERENCES "feedback_agendas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "feedback_submissions" (
    "id" TEXT NOT NULL,
    "agenda_id" TEXT NOT NULL,
    "respondent_label" TEXT,
    "respondent_email" TEXT,
    "is_anonymous" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feedback_submissions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "feedback_submissions_agenda_idx" ON "feedback_submissions"("agenda_id");

ALTER TABLE "feedback_submissions"
ADD CONSTRAINT "feedback_submissions_agenda_id_fkey"
FOREIGN KEY ("agenda_id") REFERENCES "feedback_agendas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "feedback_scores" (
    "id" TEXT NOT NULL,
    "submission_id" TEXT NOT NULL,
    "question_id" TEXT NOT NULL,
    "score" INTEGER NOT NULL,

    CONSTRAINT "feedback_scores_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "feedback_scores_submission_question_key"
ON "feedback_scores"("submission_id", "question_id");
CREATE INDEX IF NOT EXISTS "feedback_scores_question_idx" ON "feedback_scores"("question_id");

ALTER TABLE "feedback_scores"
ADD CONSTRAINT "feedback_scores_submission_id_fkey"
FOREIGN KEY ("submission_id") REFERENCES "feedback_submissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "feedback_scores"
ADD CONSTRAINT "feedback_scores_question_id_fkey"
FOREIGN KEY ("question_id") REFERENCES "feedback_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
