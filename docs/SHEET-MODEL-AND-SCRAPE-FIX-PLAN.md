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
| **SHT-01** | Shopify gets category (`aa-1-13-7` Shirts) and Type `Shirting`, but **sheet has no trace** | GraphQL enrich result is not written back to `Shopify Category` / `Product category` | **Planned — step 2** |
| **COL-01** | Sheet column `Product category` vs Shopify field **Type** | Naming mismatch confuses QA | **Planned — step 2 (rename/alias)** |
| **PRC-01** | Price mismatch (USD source vs EUR/other on sheet) | `competitor_currency` often empty; no regional conversion rule | **Planned — step 3** |
| **IMG-02** | Retry of same URL fails on ImgBB | Repeat uploads hit rate limits | **Planned — step 4 (reuse existing image)** |
| **RUN-01** | `Task execution timed out after 60 seconds` in Code node | Large HTML processed in one pass | **Planned — step 5 (trim payload)** |

---

## 4. Step plan (small, testable, in order)

### Step 1 — Colour recovery (DONE)
- `scripts/n8n-scrape-extractors.js`: derive a single colour from title suffix, colour-like tag, or handle slug when Shopify options have no colour.
- `scripts/n8n-shopify-variants.js`: name scraped options **Size / Color / Length**; if scrape has no colour and the sheet holds **exactly one** colour, use it. Generic 10-colour presets are **never** invented onto scraped rows.
- `scripts/sync-n8n-js-to-workflows.py`: pushes repo JS into both workflow JSONs so n8n import matches the repo.
- Tests: `node scripts/test-scrape-extractors.js`, `node scripts/test-shopify-variants.js`.

### Step 2 — Sheet write-back + column naming
- Write GraphQL enrich results back to the row: `Shopify Category` (GID), `Product category` (Shopify Type), `QA Issues` note.
- Add **Type** as the operator-facing label for `Product category` (rename in sheet header, keep portal/n8n mapping aligned).
- Acceptance: for any PASS row, sheet GID == Shopify admin category.

### Step 3 — Price and currency truth
- Always write `Competitor currency` from the source (Shopify JSON `price_currency`, JSON-LD `priceCurrency`, or page meta).
- Keep **source price** and **sell price** separate; document conversion policy (fixed rate vs manual).
- Acceptance: no row shows EUR for a USD-only site.

### Step 4 — Retry without re-uploading images
- If `Generated Image URL` exists, reuse it (skip Photoroom + ImgBB) on retry.
- Add backoff so repeated RETRY on one URL cannot hammer ImgBB.
- Acceptance: three consecutive retries on one URL complete without image errors.

### Step 5 — Code node timeouts
- Trim HTML before heavy parsing (strip scripts/styles, cap excerpt), prefer Shopify `.json` when available.
- Acceptance: no 60-second task-runner aborts on the slowest known URLs.

### Step 6 — Move lookups from CSV files to Postgres
- Tables: `lookup_product_type`, `lookup_collection`, `prompt_library`, `variant_library`, `taxonomy_keyword`.
- Portal reads them (cached) instead of repo CSVs; edit without redeploy.
- Keep CSVs as seed/import files so nothing is lost.
- Acceptance: change a mapping in the database, next Run uses it — no deploy, no sheet import.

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
