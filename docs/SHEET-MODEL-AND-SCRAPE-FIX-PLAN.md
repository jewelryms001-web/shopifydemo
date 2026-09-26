# Sheet model decision + scrape fix plan (step by step)

Source of issues: `QA Bug analisys/Evarlane.pdf`, Black Halo / Tecovas / American Rag rows.

---

## 1. Decision: which sheet model do we keep?

| Model | File | What it is | Verdict |
|-------|------|------------|---------|
| **Values row (portal writes lookups)** | `sheet-first-test-row.csv` | Portal fills Vendor, category, variant preset, prompt, taxonomy before n8n runs | **KEEP — main model** |
| **Formula row (sheet computes lookups)** | `sheet-first-formula-row.csv` | Google Sheets formulas read LookupTables / PromptLibrary / VariantLibrary | **KEEP as reference only — do not re-import** |

Reasons to keep the values model:

- Portal already computes the same lookups (`apps/portal/lib/lookup-enrich.ts`) from repo CSVs — one place to fix, not 20 formulas.
- Formula rows break when a column moves; portal writes by **header name**.
- The formula row only has formulas in **21 of 55 columns** (vendor, category, variant, prompt, disclosure). Everything after scrape is written by n8n either way.

**Consequence:** the Google Sheet is a **transport + audit log**, not the brain. Lookup data lives in the repo (and later in Postgres).

---

## 2. What the portal does today (plain words)

On **Run**: writes URL, sets `Batch run = RETRY`, clears old outputs, then fills the “starter pack” — Vendor, Product category, Collection, Variant preset, Prompt, Shopify Category — all guessed **from the URL text only**.

That is why the sheet looks “instantly alive” while the real product does not exist yet. Columns filled early are **guesses**; columns filled later (Title, Scrape Status, QA, Shopify Product URL) are **facts**.

---

## 3. Confirmed defects from the Everlane PDF

| ID | Symptom | Root cause | Status |
|----|---------|------------|--------|
| **SCR-03** | Sizes scraped, **Colors empty**; our preset colours also missing in Shopify | Sites like Everlane sell **one colour per product**: Shopify options contain **Size only**; colour lives in title (`… \| Ponderosa Pine`), tags, or handle | **Fixed** — `deriveSingleColor` + single-colour fallback in variants |
| **VAR-03** | Draft shows `Option 1` / `Option 2` instead of Size / Color | Scraped variants had no option names | **Fixed** — `inferScrapedOptionNames` classifies size / colour / length |
| **SHT-01** | Shopify gets category (`aa-1-13-7` Shirts) and Type `Shirting`, but **sheet has no trace** | GraphQL enrich result is not written back to `Shopify Category` / `Product category` | **Fixed — step 2** (`Update sheet Shopify URLs` write-back) |
| **COL-01** | Sheet column `Product category` vs Shopify field **Type** | Naming mismatch confuses QA | **Fixed — step 2** (portal + n8n write **Type** alias) |
| **PRC-01** | Price mismatch (USD source vs EUR/other on sheet) | `competitor_currency` often empty; no regional conversion rule | **Fixed — step 3** (normalize + URL infer) |
| **IMG-02** | Retry of same URL fails on ImgBB | Repeat uploads hit rate limits | **Fixed — step 4** (preserve `Generated Image URL` on portal RETRY) |
| **RUN-01** | `Task execution timed out after 60 seconds` in Code node | Large HTML processed in one pass | **Fixed — step 5** (`trimHtmlForParse`) |

---

## 4. Step plan (small, testable, in order)

### Step 1 — Colour recovery (DONE)
- `scripts/n8n-scrape-extractors.js`: derive a single colour from title suffix, colour-like tag, or handle slug when Shopify options have no colour.
- `scripts/n8n-shopify-variants.js`: name scraped options **Size / Color / Length**; if scrape has no colour and the sheet holds **exactly one** colour, use it. Generic 10-colour presets are **never** invented onto scraped rows.
- `scripts/sync-n8n-js-to-workflows.py`: pushes repo JS into both workflow JSONs so n8n import matches the repo.
- Tests: `node scripts/test-scrape-extractors.js`, `node scripts/test-shopify-variants.js`.

### Step 2 — Sheet write-back + column naming (DONE)
- `Update sheet Shopify URLs` writes `Shopify Category`, `Product category`, and **Type** from GraphQL / build payload.
- `Parse GraphQL enrich result` exposes `shopify_type`, `category_gid`, `category_label`.
- Portal writes **Type** alongside `Product category` on Run prep.
- Apply: `python3 scripts/patch-plan-steps-workflow.py` then re-import workflow JSON.

### Step 3 — Price and currency truth (DONE)
- `normalizeCurrency`, `inferCurrencyFromUrl`, EUR/GBP heuristics; Shopify `.json` layer sets currency when present.
- `buildStructuredProduct` fills currency when price exists but currency was empty.

### Step 4 — Retry without re-uploading images (DONE)
- Portal no longer clears `Generated Image URL` on RETRY; n8n reuses ImgBB when `Batch run` is RETRY/GO.
- Active product row: skip Photoroom when ImgBB URL exists even if a draft URL is still on the row during retry.

### Step 5 — Code node timeouts (DONE)
- `trimHtmlForParse` strips scripts/styles and caps HTML before merge/extract (Prepare page + structured build).

### Step 6 — Move lookups from CSV files to Postgres (DONE)
- Prisma model `lookup_datasets` (ids: `vendor_domain`, `product_type`, `collection`, `prompt_library`, `variant_library`, `taxonomy_keywords`).
- Portal `refreshLookupCache()` reads DB when seeded, else CSV fallback.
- Seed: `cd apps/portal && npx prisma migrate deploy && npx tsx ../../scripts/seed-portal-lookups.ts`
- Acceptance: edit a row in `lookup_datasets`, call `refreshLookupCache(true)` (or restart portal) — next Run uses it.

---

## 5. Operator rules (no code)

- Paste **single product URLs** (`/products/…`), never collection or category pages.
- Treat the row as finished only when **Shopify Product URL** is filled.
- For portal-only work keep **Schedule batch** and **Google Sheets Trigger** deactivated in n8n.

---

## 6. How to apply the n8n side

```bash
python3 scripts/sync-n8n-js-to-workflows.py   # repo JS -> workflow JSON
node scripts/test-scrape-extractors.js
node scripts/test-shopify-variants.js
```

Then import `PortalShopiProAddV5.10.7.json` into n8n, reattach credentials, and **Publish**. No Google Sheet re-import is required for these steps.
