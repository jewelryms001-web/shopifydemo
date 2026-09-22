# ShopifyProductAdd Portal

Enterprise SaaS **shell** (Product + Run + Connect tabs). Matches the CEO deck color palette.

**Product tab:** paste a competitor URL → animated pipeline → sheet-aligned fields + Shopify-style preview card.  
**Execution today:** `ShopifyProductAdd.V2.json` (n8n) + Google Sheets pilot.  
**This app:** UI preview on Vercel — Mango linen demo is fully wired; other URLs use HTTP scrape + fallback copy.

### SQLite on Vercel

The database file is stored under **`/tmp`** when `VERCEL=1` (writable on serverless). Locally it uses `apps/portal/data/portal.db`. Override with `PORTAL_DB_DIR` if needed.

## Local dev

```bash
cd apps/portal
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Deploy on Vercel

1. Import the **same** GitHub repo.
2. Set **Root Directory** to `apps/portal` (not repo root).
3. Framework preset: Next.js.
4. Deploy.

Optional env (later): `N8N_BASE_URL`, `N8N_API_KEY` for run history.

## Related paths

| Path | Role |
|------|------|
| `/ShopifyProductAdd.V2.json` | n8n workflow |
| `/presentation/workflow-ceo-presentation.html` | CEO deck |
| `/docs/DEAL-CLOSE-PLAN.md` | Deal → SaaS plan |
