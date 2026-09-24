# Sheet-first safe phase (no big-bang)

**Goal:** Keep **Google Sheet + n8n** as source of truth while scraping matures. Improve lookup, taxonomy, and prompts **incrementally** — not replace all formulas and JS at once.

---

## What stays the same (safe)

| Layer | Keep |
|-------|------|
| **n8n** | Validate → scrape → AI → QA → Shopify + sheet write-back |
| **Lookup JS in n8n** | Still runs post-scrape; can refine category/taxonomy from title |
| **Sheet tabs** | LookupTables, PromptLibrary, VariantLibrary, DisclosureLibrary for batch/manual |
| **Master row model** | `sheet-first-test-row.csv` = **values**, not formula rows |

---

## What Render portal does now (Pass 1 — URL only)

On each **Run**, before webhook:

1. Clears scrape / QA / Shopify **outputs** (not lookup inputs).  
2. Writes from repo files (same data as lookup CSVs + prompt library):  
   - Vendor, **Product category**, Collection, Variant preset + options  
   - **Prompt ID** + full prompt columns (auto-picked)  
   - **Shopify Category** = taxonomy **GID** from `lookup/shopify-taxonomy-gids.json`  
3. Sets **Batch run = RETRY** (on write) so n8n re-processes.

**n8n Pass 2 (unchanged):** After scrape, workflow can still override taxonomy via ORG rules + title.

---

## `sheet-first-test-row.csv` — what to put in row 2

You do **not** need formulas. Either leave row 2 empty (portal fills on Run) or seed like row 2 in git:

| Column group | Filled by portal? | Notes |
|--------------|-------------------|--------|
| Product URL | You or portal | Trigger |
| Vendor, Product category, Collection | Yes | From lookup maps |
| Variant profile / preset / Option 1–3 | Yes | From variant library |
| Prompt ID + Prompt Title…Category | Yes | Auto from category + URL |
| Shopify Category | Yes | `gid://shopify/TaxonomyCategory/…` |
| Title, Description, Scrape*, QA*, Shopify URL | Cleared then **n8n** | Do not hand-edit before run |

Re-import **PromptLibrary** tab from `sheet-prompt-library.csv` after prompt updates.

---

## Prompt auto-pick (portal ≈ old `Prompt ID` formula)

Priority examples (URL + **Product category** + gender):

| Situation | Prompt ID |
|-----------|-----------|
| Men's linen shirt URL | `mango-linen-qa90` |
| Men's jeans | `mens-jeans-qa90` |
| Men's shirt (general) | `mens-shirt-qa90` |
| Men's tee | `mens-tee-qa90` |
| Men's pants / shorts / knit | `mens-pants-qa90` / `mens-shorts-qa90` / `mens-knit-qa90` |
| Women's dress / trousers / top / jeans / skirt / outerwear | `womens-*-qa90` |
| Kids URL | `kids-fashion-qa90` |
| Anything else | **`generic-fashion-qa90`** (QA target ≥ 90) |

Specialist prompts stay for high-volume categories; **generic-fashion-qa90** is the safety net.

---

## Taxonomy JSON

- File: **`lookup/shopify-taxonomy-gids.json`**  
- Portal maps **product type row** `shopify_taxonomy_keyword` + category/URL hints → **Shopify Category** GID on sheet.  
- Refresh GIDs: `docs/SHOPIFY-TAXONOMY.md` (`fetch-shopify-taxonomy.py`).  
- n8n still applies ORG rules if sheet GID blank.

---

## Triggers (timing)

| Mode | Recommendation |
|------|----------------|
| **Portal only** | Webhook on; **disable** Google Sheets trigger (avoid double runs) |
| **Bulk backlog** | Batch run **GO** + schedule; portal not used |

Sheet remains the **audit trail**; Shopify is the **storefront output**. If they diverge, fix sheet write nodes first.

---

## Next safe steps (ordered)

1. Redeploy Render + re-import **PromptLibrary** tab from CSV.  
2. Test 5 URLs; confirm row has **Prompt ID**, **Shopify Category** GID, **Collection**.  
3. Tune **generic-fashion-qa90** from QA failures (overlap % in sheet).  
4. Later: n8n **Pass 2** code node to re-run lookup on Title (optional, one node).  
5. Later: Shopify **update-by-gid** for same URL (idempotency).

See also: `docs/PORTAL-AUTOMATION-ROADMAP.md`.
