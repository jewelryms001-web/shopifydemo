# Portal (Vercel) → n8n → Google Sheet — lil-by-lil setup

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
   - `GOOGLE_SHEETS_RANGE` — e.g. `Master_Sheetv1!A:BF` (tab name + columns)
   - `GOOGLE_SERVICE_ACCOUNT_JSON` — paste full JSON (one line)

Use the **same spreadsheet ID** as in `ShopifyProductAdd.V2.json` unless you use a copy.

## 3. n8n Webhook (14-day trial is enough)

1. Duplicate workflow → **ShopifyProductAdd-Portal**.
2. Add **Webhook** node (POST), path e.g. `portal-product`.
3. First **Code** node after webhook:

   - Read `$json.body.product_url` (or `$json.product_url`).
   - Optional: reject if header `X-Portal-Secret` ≠ your secret.
   - Output the same fields as **Active product row** (`Product URL`, etc.).

4. Connect into your existing scrape → AI → Shopify path (or let sheet trigger handle the row the portal appended).

5. Copy **Production Webhook URL** → Vercel `N8N_WEBHOOK_URL`.
6. Set `N8N_WEBHOOK_SECRET` on Vercel and check it in n8n Code node.

**Tip:** Portal appends **Product URL** in column A if that URL is not already on the sheet. Your workflow can still use the Google Sheets trigger when Price/URL changes.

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
