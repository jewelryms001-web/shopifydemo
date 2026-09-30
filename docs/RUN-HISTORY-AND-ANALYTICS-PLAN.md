# Run history & analytics

**Status:** Phase 1 + UI (History + Analysis tabs) implemented in portal.

- **Storage:** Render Postgres `run_sheet_snapshots` (one row per finished Run — complete or QA fail).
- **UI (dev-only, not in app nav):**
  - `/history` — browse by product URL, open competitor site, click run → all snapshot fields + preview
  - `/history?url=https://…` — filter runs for one URL
  - `/analysis` — roadmap objectives O1–O6, pipeline funnel, category/vendor/prompt breakdowns (up to 500 snapshots)
- **API:** `GET /api/runs/history`, `GET /api/runs/history/:id`, `GET /api/runs/analytics`.

Runs **before** deploy do not backfill. **Restore last run** in the browser is separate (sessionStorage).

Requires `DATABASE_URL` on Render. Without it, tabs show an empty state message.

If Postgres is set but History is empty while Product runs look successful: snapshots are written at **job finalize** (not on every poll). Use **Sync History from Google Sheet** on `/history`, or Product → **Refresh sheet** (reconcile). API: `POST /api/runs/backfill-history`.

**Migrations:** Prisma — see `docs/PORTAL-DATABASE.md`.
