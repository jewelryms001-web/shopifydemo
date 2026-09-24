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

### Portal auto-prep (recommended)

When you paste a URL in the **Product** tab and run, the portal **before n8n**:

1. Finds the row (same URL → reuse row; else first empty **Product URL** row).
2. **Clears** scrape/AI/Shopify output columns (QA, Shopify Product URL, Title, etc.).
3. **Fills lookups** from repo CSVs (bundled in `apps/portal/data/`): **Vendor**, **Product category** (e.g. Men > Shirts > Linen, Men > Pants > Casual), **Variant preset** + options, **Collection**, **Prompt ID** + prompt library text.

You only need headers on the master tab; optional seed row in **[`sheet-first-test-row.csv`](../sheet-first-test-row.csv)**.

Example after auto-prep (Mango linen URL):

| Column | Value |
|--------|--------|
| Vendor | Mango |
| Product category | Men > Shirts > Linen |
| Variant preset ID | uk-shirts |
| Prompt ID | mango-linen-qa90 |
| Batch run | *(empty)* |

Manual sheet test (no portal): use row 2 in `sheet-first-test-row.csv` or paste URL + lookup columns by hand.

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
