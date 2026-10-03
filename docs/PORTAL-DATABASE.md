# Portal database (Postgres + Prisma)

## Stack

| Piece | Tool |
|-------|------|
| **Render Postgres** | `DATABASE_URL` on the portal web service |
| **Schema & migrations** | **Prisma 6** — `apps/portal/prisma/schema.prisma` |
| **Migration history** | Git folder `apps/portal/prisma/migrations/` + table `_prisma_migrations` in Postgres |
| **App access** | `@prisma/client` via `apps/portal/lib/prisma.ts` and `jobs-pg.ts` |
| **Local SQLite** (`portal.db`) | **Not Prisma** — credentials demo only in `lib/db.ts` |

We **no longer** run `CREATE TABLE IF NOT EXISTS` on each request. Schema changes go through **new migration files**.

---

## Production (Render)

1. **Build:** `npm ci && npm run build` → runs `prisma generate`.
2. **Start:** `npm start` → **`prisma migrate deploy`** then `next start`.
3. Every deploy applies **pending** migrations in order.

---

## Existing DB already created by the old lazy SQL?

Render **start** runs `scripts/prisma-migrate-deploy.mjs`. If Prisma returns **P3005** (database not empty, no `_prisma_migrations`), it automatically runs:

```bash
prisma migrate resolve --applied 20250924180000_init_portal_jobs
prisma migrate deploy
```

Manual baseline (only if auto-baseline fails):

```bash
cd apps/portal
npx prisma migrate resolve --applied 20250924180000_init_portal_jobs
npx prisma migrate deploy
```

---

## Adding a schema change (developers)

```bash
cd apps/portal
# edit prisma/schema.prisma
npm run db:migrate -- --name describe_your_change
git add prisma/migrations prisma/schema.prisma
```

Commit the new folder under `prisma/migrations/`. Render will apply it on next deploy.

Useful commands:

| Command | Purpose |
|---------|---------|
| `npm run db:status` | See applied vs pending migrations |
| `npm run db:deploy` | Apply pending (same as production start step) |

---

## Models (current)

- **QaUser** → `qa_users` (QA tester registration)
- **ProductJob** → `product_jobs` (portal Run lifecycle, optional `qa_user_id`, optional `batch_item_id`)
- **RunSheetSnapshot** → `run_sheet_snapshots` (sheet JSON at end of Run)
- **Batch** → `batches` (Batch tab upload, ≤ 30 URLs, `tenant_id` = `default` until multi-tenant)
- **BatchItem** → `batch_items` (one URL per row; unique per batch; partial unique index keeps one live run per URL per tenant — SQL only, not in Prisma schema)

QA auth: `/login`, `/register` — session cookie `portal_qa_session`. **Run pipeline requires sign-in** (n8n mode).

Main tabs (QA sign-in for data tabs): `/product`, `/batch`, `/lookups`, `/connect`, `/history`, `/analytics`. Dev-only: `/feedback/manage`.

Batch APIs: `GET /api/batches/template` (CSV), `POST /api/batches/validate` (pre-flight report, creates nothing), `POST /api/batches` (re-validates, saves as `ready`), `GET /api/batches`, `GET|DELETE /api/batches/:id`. Plan: `docs/BATCH-UPLOAD-AND-MULTI-TENANT-PLAN.md`.

Portal peek (B1.5): before n8n the portal reads each competitor page once (`lib/product-peek.ts`: Shopify `/products/<handle>.json` → HTML JSON-LD / OpenGraph / embedded product JSON, ~8 s timeout, fail-soft, 10-min in-process cache). It infers Men / Women / Kids from URL + title + product_type + tags + description (`inferAudience`, 0–100 confidence, ≥70 = run without a manual pick) and runs the lookup rules with the real title/description. Used by `POST /api/batches/validate|/api/batches` (6 parallel, 40 s budget; rows still unclear become `needs_audience` and are skipped, not blocking; result cached in `batch_items.peek_json`), `POST /api/jobs/start` and `POST /api/lookups/preview` (genderless URL runs when confident, else 400 with `needsAudience` + the guess). Typed title/description always win over the page read.

Public feedback surveys: `/feedback/s/{token}` (shareable 1–10 ratings, no login).
