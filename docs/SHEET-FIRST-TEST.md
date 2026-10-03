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

You only need headers on the master tab; optional seed row in **[`sheet-first-test-row.csv`](../sheet-first-test-row.csv)** (regenerate after column changes: `python3 scripts/generate-sheet-first-test-row.py`).

Row 1 must include the AI view columns before legacy **Generated Image URL**: `Generated Front URL`, `Generated Back URL`, `Generated Material URL`, `Image views status`, `Model face ID`.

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

---

## UI stuck loading but n8n executions go green

The portal **does not** watch n8n — it **polls the Google Sheet** every 3s until the row looks finished.

| Symptom | Likely cause |
|---------|----------------|
| Status: **No sheet row found for this URL** | Render `GOOGLE_SHEETS_ID` / `GOOGLE_SHEETS_RANGE` ≠ n8n tab, or service account cannot read the sheet |
| **Queue** done, **Scrape** spinning, no preview | Row found (lookup columns) but n8n has not written **Scrape Status** / **Title** yet — or writes a **different row** |
| Many executions per Run | **Google Sheets trigger** on Product URL **and** portal webhook both fire — expect ~2× runs; **deactivate** the Sheets trigger if you only use the portal |
| Green n8n run in 1–2s, no scrape on sheet | Validate skipped the row (**QA PASS≥90** or **Shopify URL** still set). Portal now sets **Batch run = RETRY** and clears outputs on each Run — redeploy Render and merge latest `main` |

Check **Master_Sheetv1** row for your URL while n8n runs: **Title**, **Scrape Status**, **Shopify Product URL** should fill in order.

---

## n8n: `Portal webhook intake` — access to env vars denied

**Cause:** n8n Cloud / n8n 2.x blocks `$env` inside **Code** nodes.

**Fix (pick one):**

1. Re-import latest [`PortalShopiProAddV5.10.7.json`](../PortalShopiProAddV5.10.7.json) (uses `$vars`, not `$env`), **Publish**.
2. n8n **Settings → Variables** → `PORTAL_WEBHOOK_SECRET` = same as Render `N8N_WEBHOOK_SECRET`.
3. Or edit **Portal webhook intake** in n8n: replace `$env.PORTAL_WEBHOOK_SECRET` with `$vars.PORTAL_WEBHOOK_SECRET`, or paste the secret into `PORTAL_SECRET_INLINE` in the node code.

Until this is fixed, **every portal Run fails at intake** — sheet stays on “waiting for scrape”.

---

## Product tab — RETRY, refresh, and not losing a finished Run

| Control | What it does |
|---------|----------------|
| **Run pipeline** | Sheet RETRY + clear outputs; polls sheet every **3s** until row **changes** after prep (avoids stale QA/Shopify from the previous run) |
| **Refresh** (↻ next to Run) | `GET /api/sheet/row?url=…` — live sheet columns for the URL in the box; confirms before replacing fields |
| **Restore last run** | Brings back the last **finished** Run from browser `sessionStorage` (survives refresh-from-sheet and tab reload) |
| **Clear URL** (×) | Clears competitor URL only |
| **Refresh preview** | Reloads Shopify preview images; refreshes from sheet if preview is empty |

Closing the tab while **Processing…** shows a browser warning. Finished runs are also stored in Postgres **`run_sheet_snapshots`** (one row per completed job on Render).

**QA FAIL / FAIL_COPY:** n8n stops without Shopify URL. Portal treats that as a **finished Run** (stops Processing, shows sheet fields + QA message). Without this, the button would spin until timeout because only QA **PASS** or Shopify URL counted as “done.”
