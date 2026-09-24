-- CreateTable
CREATE TABLE "qa_users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "qa_users_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "qa_users_email_key" ON "qa_users"("email");

-- AlterTable
ALTER TABLE "product_jobs" ADD COLUMN "qa_user_id" TEXT;

-- CreateIndex
CREATE INDEX "product_jobs_qa_user_idx" ON "product_jobs"("qa_user_id");

-- AddForeignKey
ALTER TABLE "product_jobs" ADD CONSTRAINT "product_jobs_qa_user_id_fkey" FOREIGN KEY ("qa_user_id") REFERENCES "qa_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
