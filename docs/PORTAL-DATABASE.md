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

If `product_jobs` / `run_sheet_snapshots` **already exist** before the first Prisma deploy, `migrate deploy` may fail on “relation already exists”. **Baseline once** (from your machine with production `DATABASE_URL`, or Render shell):

```bash
cd apps/portal
npx prisma migrate resolve --applied 20250924180000_init_portal_jobs
npx prisma migrate deploy
```

That marks the init migration as applied without re-running CREATE TABLE. New migrations after that apply normally.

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

- **ProductJob** → `product_jobs` (portal Run lifecycle)
- **RunSheetSnapshot** → `run_sheet_snapshots` (sheet JSON at end of Run)

Dev-only UI: `/history`, `/analysis` (same host as portal).
