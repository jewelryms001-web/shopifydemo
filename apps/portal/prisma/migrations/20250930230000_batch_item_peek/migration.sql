-- B1.5: cache the portal peek (title, audience guess, lookups) on each batch item.
-- Idempotent so `prisma migrate deploy` is safe on databases that were patched by hand.
ALTER TABLE "batch_items" ADD COLUMN IF NOT EXISTS "peek_json" JSONB;
