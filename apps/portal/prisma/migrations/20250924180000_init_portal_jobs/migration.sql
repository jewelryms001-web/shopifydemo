-- CreateTable
CREATE TABLE "product_jobs" (
    "id" TEXT NOT NULL,
    "product_url" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "error_message" TEXT,
    "sheet_baseline_fp" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "run_sheet_snapshots" (
    "id" TEXT NOT NULL,
    "job_id" TEXT NOT NULL,
    "product_url" TEXT NOT NULL,
    "payload_json" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "run_sheet_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "product_jobs_url_idx" ON "product_jobs"("product_url");

-- CreateIndex
CREATE INDEX "run_sheet_snapshots_job_idx" ON "run_sheet_snapshots"("job_id");

-- CreateIndex
CREATE INDEX "run_sheet_snapshots_created_idx" ON "run_sheet_snapshots"("created_at" DESC);

-- AddForeignKey
ALTER TABLE "run_sheet_snapshots" ADD CONSTRAINT "run_sheet_snapshots_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "product_jobs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
