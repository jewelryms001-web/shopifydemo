# Deal close → SaaS portal plan

## Ask

Approve **Phase 2 product**: Next.js portal on Vercel (credentials + workflow UI) while **n8n + Sheets** keep running production until API parity.

## Repo layout

| Path | Purpose |
|------|---------|
| `ShopifyProductAdd.V2.json` | n8n execution engine (unchanged) |
| `sheet-*.csv` | Pilot control plane |
| `presentation/workflow-ceo-presentation.html` | CEO / investor deck |
| `apps/portal/` | **Vercel root** — customer-facing SaaS shell |

## Vercel

1. New project → **Root Directory** = `apps/portal`
2. Framework: Next.js (auto-detected)
3. Do not set repo root as Vercel root (avoids deploying n8n JSON)

## Demo order

1. CEO deck (closing slides)
2. Live n8n + Google Sheet
3. Portal URL — Credentials + Workflow tabs (read-only v0)

## Roadmap after sign-off

| Phase | Deliverable |
|-------|-------------|
| 0 | Portal shell (this PR) |
| 1 | Run history via n8n API |
| 2 | Credentials vault in DB |
| 3 | Submit URL from app → webhook → workflow |
| 4 | Workers + Postgres; n8n for edge cases |
