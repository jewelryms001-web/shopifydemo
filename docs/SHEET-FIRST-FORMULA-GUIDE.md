# Sheet-first testing with formulas (lookup + auto prompt)

Use this when you **improve n8n + sheet**, not portal JS. Portal can write **URL only**; **Google Sheets formulas** decide vendor, category, collection, variants, and **Prompt ID**.

---

## Files

| File | Use |
|------|-----|
| **`sheet-first-formula-row.csv`** | Row 2 template: same formulas as `sheet-products.csv` + **auto Prompt ID** in column Z |
| **`sheet-first-test-row.csv`** | Values-only example (portal `enrich` mode) |
| **`sheet-lookup-tables.csv`** | LookupTables tab |
| **`sheet-prompt-library.csv`** | PromptLibrary tab |

---

## Setup Master_Sheetv1 (once)

1. Row **1** = headers (from any sheet CSV).  
2. Row **2** = paste from **`sheet-first-formula-row.csv`** (import or copy-paste).  
   - Leave **Product URL** (A2) empty or paste one test URL.  
3. **Drag row 2 down** to rows 3–20 (fill handle) so every test row has the same formulas.  
4. Import tabs: LookupTables, PromptLibrary, VariantLibrary, DisclosureLibrary.

---

## Auto lookup (same as product CSV)

Formulas use **`$A2 & " " & $N2 & " " & $O2`**:

| Phase | What drives lookup |
|-------|-------------------|
| **Before scrape** | **Product URL** only (columns N, O empty) |
| **After scrape** | URL + **Title** + **Description** (category/collection/prompt can refine) |

**Scrape wins over URL-only guess** when Title/Description exist — same as full `sheet-products.csv` design.

Columns filled by formulas (not typed):

- Vendor, Product category, Variant profile, Collection, Option 1–3  
- **Prompt ID** (new auto formula) → Prompt Title…Category from PromptLibrary  
- Disclosures, etc.

---

## Auto Prompt ID (column Z)

Formula picks prompt from **Product category** (D) + URL (A), e.g.:

| Product category pattern | Prompt ID |
|--------------------------|-----------|
| Men + linen | `mango-linen-qa90` |
| Men > Jeans | `mens-jeans-qa90` |
| Men > Shorts | `mens-shorts-qa90` |
| Men > Pants | `mens-pants-qa90` |
| Men > Shirts | `mens-shirt-qa90` |
| Women > Dresses | `womens-dress-qa90` |
| Women > Pants/Trousers | `womens-trouser-qa90` |
| Women tops | `womens-top-qa90` |
| Kids URL | `kids-fashion-qa90` |
| Else | **`generic-fashion-qa90`** |

Prompt text columns (AA–AH) still **INDEX from PromptLibrary** by `$Z2` — same as before, but you no longer type Prompt ID by hand.

---

## Next free row + same URL

| Rule | Behavior |
|------|----------|
| **New URL** | First row where **Product URL** is empty (portal + n8n) |
| **Same URL again** | Reuse that row; clear **outputs**; set **Batch run = RETRY** |
| **SKU** | **Idempotency key** — n8n keeps existing `CATE-XXXXXX` on row if present; portal **does not clear SKU** on re-run |

Shopify update-by-SKU/handle is still n8n’s job; sheet SKU stays stable for the same row.

---

## Render portal mode for formula testing

Set on Render:

```bash
PORTAL_SHEET_PREP=url-only
```

Then each **Run**:

1. Writes **Product URL** only (column A) on next free / same URL row.  
2. Sets **Batch run = RETRY** on that row.  
3. Clears **output** columns on re-run — **does not** overwrite formula columns.

Default `PORTAL_SHEET_PREP=enrich` writes full lookup values (for rows **without** formulas).

---

## n8n

- Unchanged engine: Validate → scrape → AI (reads **Prompt *** columns) → QA → Shopify.  
- **Source Product URL** = scraped URL reference.  
- Do not rely on portal for lookup when using **url-only** + formulas.

---

## Checklist before a test

- [ ] Formula rows 2–20 on Master_Sheetv1  
- [ ] PromptLibrary imported (includes `generic-fashion-qa90`)  
- [ ] `PORTAL_SHEET_PREP=url-only` if testing sheet formulas  
- [ ] Google Sheets trigger **off** if using portal webhook only  
- [ ] Same URL twice → same row, same **SKU**, new scrape/AI columns
