# Batch run + schedule (Master_Sheetv1)

## Why the workflow stopped after 4 URLs

The **Google Sheets Trigger** only sends the **row that changed** into **Validate sheet row**. If you cleared URLs on several rows, n8n often saw **only empty URL rows**, skipped them, and returned **`nothing_to_process`** — even when other rows still had URLs.

**Fix (in latest `ShopifyProductAdd.V2.json`):** trigger and schedule both **read the full sheet** first, then pick the **first pending row** (top to bottom).

## CSV readiness

Run locally:

```bash
python3 scripts/audit-sheet-csvs.py
```

You need these tabs imported from repo CSVs:

| File | Tab |
|------|-----|
| `sheet-products.csv` | Master_Sheetv1 (or paste URLs + Prompt ID) |
| `sheet-lookup-tables.csv` | LookupTables |
| `sheet-prompt-library.csv` | PromptLibrary |
| `sheet-variant-library.csv` | VariantLibrary |
| `sheet-disclosure-library.csv` | DisclosureLibrary |

Add column **`Batch run`** on the products tab (included in generated `sheet-products.csv`).

## Batch run column

| Value | Meaning |
|-------|---------|
| *(empty)* | Manual only — change **Product URL** to trigger one row |
| `GO` | **Schedule batch** may pick this row (one per 5‑minute tick) |
| `DONE` | Optional — you marked it finished |
| `SKIP` | Optional — never pick for batch |

## How to run a batch (12 URLs)

1. Re-import **`ShopifyProductAdd.V2.json`** in n8n.
2. Import updated CSVs (especially **Batch run** column).
3. Rows 2–13: **Product URL** + **Prompt ID** + **`Batch run` = `GO`**.
4. Workflow **Active**.
5. **Schedule batch** runs every **5 minutes** and processes **one** `GO` row that is not already done (no **Shopify Product URL** / PASS).

Still works: edit **Product URL** on a single row for an immediate run (poll ~1 min).

## Re-run a failed row

Clear **QA Status** / **AI Score** (and **Shopify Product URL** if redoing Shopify). Set **Batch run** = `GO` again or re-touch **Product URL**.

## Tuning

In n8n, open **Schedule batch** to change interval (default 5 minutes). Use longer intervals if runs take 5+ minutes each.
