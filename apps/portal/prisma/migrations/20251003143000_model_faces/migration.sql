-- Model face library (portal ImgBB + Postgres; sheet column Model face ID)

CREATE TABLE "model_faces" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL DEFAULT 'default',
    "audience" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "imgbb_url" TEXT NOT NULL,
    "imgbb_display_url" TEXT NOT NULL,
    "imgbb_delete_url" TEXT,
    "rights_confirmed" BOOLEAN NOT NULL DEFAULT false,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "model_faces_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "model_faces_tenant_audience_idx" ON "model_faces"("tenant_id", "audience");
