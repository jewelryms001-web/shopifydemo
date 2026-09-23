# First sheet test (portal + n8n)

## Fix n8n 404 (`webhook not registered`)

Secret is **not** the cause. n8n says:

> The workflow must be **active** for a production URL.

1. Open **`PortalShopiProAddV5.10.7`** in n8n.
2. Top-right toggle → **Active** (green).
3. **Save** workflow (Ctrl+S).
4. **Portal Webhook** node → **Production URL** → copy again → Render `N8N_WEBHOOK_URL`.
5. Render **Redeploy**.

Test:

```bash
curl -X POST 'https://baryon74.app.n8n.cloud/webhook/portal-product' \
  -H 'Content-Type: application/json' \
  -H 'X-Portal-Secret: YOUR_SECRET' \
  -d '{"job_id":"t1","product_url":"https://shop.mango.com/us/en/p/men/shirts/linen/regular-fit-100-linen-shirt/37031400/51/00"}'
```

Expect **200**, not 404. Then check **Executions**.

---

## Product tab — what to put on the sheet

**Do not re-import full `sheet-products.csv`** (rows 2+ are formulas for Google Sheets).

Use **[`sheet-first-test-row.csv`](../sheet-first-test-row.csv)**:

| Row | What |
|-----|------|
| **1** | Headers (already on your tab) |
| **2** | **Product URL** + **Prompt ID** only — see CSV row 2 |

Optional: paste row 2 values by hand:

- **Product URL:** Mango linen URL  
- **Prompt ID:** `mango-linen-qa90`  
- **Batch run:** leave **empty** for portal (portal ignores batch)

Clear on row 2 before retest: **Shopify Product URL**, **QA Status**, **AI Score**, **Scrape Status**.

**Delete extra blank rows 3–20** if you only test one product (stops URL landing on row 15).

---

## Other tabs (same spreadsheet)

Still required (from repo CSVs):

| Tab | File |
|-----|------|
| LookupTables | `sheet-lookup-tables.csv` |
| PromptLibrary | `sheet-prompt-library.csv` |
| VariantLibrary | `sheet-variant-library.csv` |
| DisclosureLibrary | `sheet-disclosure-library.csv` |

---

## Batch run (not for portal first test)

| Batch run | When |
|-----------|------|
| *(empty)* | Portal webhook or change Product URL |
| `GO` | Schedule batch (one row every ~5 min) |

Portal path: **leave Batch run empty**.
