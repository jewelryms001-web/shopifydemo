-- Batch upload (B0): batches + batch_items, link product_jobs to a batch item.
-- See docs/BATCH-UPLOAD-AND-MULTI-TENANT-PLAN.md. tenant_id defaults to 'default' until multi-tenant lands.

ALTER TABLE "product_jobs" ADD COLUMN IF NOT EXISTS "batch_item_id" TEXT;

CREATE TABLE IF NOT EXISTS "batches" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL DEFAULT 'default',
    "created_by_qa_user_id" TEXT,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ready',
    "source" TEXT NOT NULL DEFAULT 'csv',
    "total_count" INTEGER NOT NULL DEFAULT 0,
    "complete_count" INTEGER NOT NULL DEFAULT 0,
    "failed_count" INTEGER NOT NULL DEFAULT 0,
    "review_count" INTEGER NOT NULL DEFAULT 0,
    "concurrency_limit" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "batches_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "batch_items" (
    "id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL DEFAULT 'default',
    "position" INTEGER NOT NULL,
    "product_url" TEXT NOT NULL,
    "normalized_url" TEXT NOT NULL,
    "audience_override" TEXT,
    "title_hint" TEXT,
    "rerun_requested" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "skip_reason" TEXT,
    "sheet_row_number" INTEGER,
    "error_message" TEXT,
    "started_at" TIMESTAMPTZ(6),
    "finished_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "batch_items_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "batches_tenant_created_idx" ON "batches"("tenant_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "batch_items_tenant_url_status_idx" ON "batch_items"("tenant_id", "normalized_url", "status");
CREATE INDEX IF NOT EXISTS "batch_items_batch_position_idx" ON "batch_items"("batch_id", "position");
CREATE UNIQUE INDEX IF NOT EXISTS "batch_items_batch_url_key" ON "batch_items"("batch_id", "normalized_url");
CREATE UNIQUE INDEX IF NOT EXISTS "product_jobs_batch_item_key" ON "product_jobs"("batch_item_id");

-- One live run per URL per tenant (queued/running). Prisma cannot express partial indexes; keep in SQL.
CREATE UNIQUE INDEX IF NOT EXISTS "batch_items_live_url_key"
    ON "batch_items"("tenant_id", "normalized_url")
    WHERE "status" IN ('queued', 'running');

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_jobs_batch_item_id_fkey') THEN
        ALTER TABLE "product_jobs" ADD CONSTRAINT "product_jobs_batch_item_id_fkey"
            FOREIGN KEY ("batch_item_id") REFERENCES "batch_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'batches_created_by_qa_user_id_fkey') THEN
        ALTER TABLE "batches" ADD CONSTRAINT "batches_created_by_qa_user_id_fkey"
            FOREIGN KEY ("created_by_qa_user_id") REFERENCES "qa_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'batch_items_batch_id_fkey') THEN
        ALTER TABLE "batch_items" ADD CONSTRAINT "batch_items_batch_id_fkey"
            FOREIGN KEY ("batch_id") REFERENCES "batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
