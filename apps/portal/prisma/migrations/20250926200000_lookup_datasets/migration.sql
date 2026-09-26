-- Lookup datasets for portal enrich (seed from repo CSVs via scripts/seed-portal-lookups.mjs)

CREATE TABLE IF NOT EXISTS "lookup_datasets" (
    "id" TEXT NOT NULL,
    "rows_json" JSONB NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lookup_datasets_pkey" PRIMARY KEY ("id")
);
