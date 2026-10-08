# Portal (Vercel) → n8n → Google Sheet — lil-by-lil setup

**Workflow file to import:** [`PortalShopiProAddV5.10.7.json`](../PortalShopiProAddV5.10.7.json) (built from V2 + portal webhook — regenerate with `python3 scripts/build-portal-workflow-v5.py`).

No n8n **REST API key** required. The portal calls your **Webhook** URL, then reads the **same Google Sheet** n8n updates.

## Flow

```text
Product tab → POST /api/jobs/start
  → Render Postgres (job row)
  → append Product URL to sheet (if missing)
  → POST N8N_WEBHOOK_URL { job_id, product_url }
  → poll GET /api/jobs/:id every 3s
  → read sheet row by Product URL
  → when row complete → show fields + Shopify preview
```

## 1. Render Postgres

1. Create **PostgreSQL** on Render (free trial / paid).
2. Copy **External Database URL**.
3. Vercel → Project → Settings → Environment Variables → `DATABASE_URL`.

## 2. Google Sheet access

1. Google Cloud → Service account → JSON key.
2. Share your spreadsheet with the service account email (**Editor**).
3. Vercel env:
   - `GOOGLE_SHEETS_ID` — from sheet URL
   - `GOOGLE_SHEETS_RANGE` — e.g. `Master_Sheetv1!A:ZZ` (tab name + columns). `A:BF` hides **Batch run**, so the portal stays on Processing after the sheet says DONE.
   - `GOOGLE_SERVICE_ACCOUNT_JSON` — paste full JSON (one line)

Use the **same spreadsheet ID** as in `ShopifyProductAdd.V2.json` unless you use a copy.

## 3. n8n — import portal workflow

1. In n8n: **Import from file** → `PortalShopiProAddV5.10.7.json`.
2. Open node **Portal Webhook** → copy **Production URL** (path `portal-product`) → Vercel `N8N_WEBHOOK_URL`.
3. Optional shared secret (recommended):
   - Render / Vercel: `N8N_WEBHOOK_SECRET`
   - n8n: **Settings → Variables** → `PORTAL_WEBHOOK_SECRET` (same UUID)
   - **Do not** use `$env.PORTAL_WEBHOOK_SECRET` in Code nodes on **n8n Cloud** — you get `access to env vars denied` (n8n 2.x). The portal workflow uses **`$vars.PORTAL_WEBHOOK_SECRET`** instead.
   - Cloud workaround: open **Portal webhook intake** → set `PORTAL_SECRET_INLINE = 'your-uuid'` at the top of the code (only if Variables are unavailable).
4. **Publish** workflow. Re-attach credentials if prompted (`Google Sheets account`, `Shopify account`, etc.).

Built-in path: **Portal Webhook** → **Portal webhook intake** → **Read Master sheet rows** → **Batch route rows** (picks row by URL) → rest of V2 pipeline.

**Tip:** Portal appends **Product URL** in column A if that URL is not already on the sheet.

## 4. Vercel

Root directory: `apps/portal`. Redeploy after env vars.

## 5. “Complete” on the sheet

Portal treats a row as done when any of these match (same idea as batch skip logic):

- **Shopify Product URL** is filled, or
- **Batch run** = `DONE`, or
- **QA Status** = `PASS` and **Title** filled, or
- **Status** = `LIVE` / `LIVE_DRAFT` with scrape + title

## 6. Local dev

Without env vars, portal stays in **demo mode** (Mango sample). With all vars, **Live: Vercel → n8n → Google Sheet** banner shows.
