# Run history & analytics

**Status:** Phase 1 + UI (History + Analysis tabs) implemented in portal.

- **Storage:** Render Postgres `run_sheet_snapshots` (one row per finished Run — complete or QA fail).
- **UI (dev-only, not in app nav):** `/history` and `/analysis` — list + expand snapshot; aggregates from last 300 snapshots.
- **API:** `GET /api/runs/history`, `GET /api/runs/history/:id`, `GET /api/runs/analytics`.

Runs **before** deploy do not backfill. **Restore last run** in the browser is separate (sessionStorage).

Requires `DATABASE_URL` on Render. Without it, tabs show an empty state message.

**Migrations:** Prisma — see `docs/PORTAL-DATABASE.md`.
