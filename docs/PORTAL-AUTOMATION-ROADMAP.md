# Portal automation roadmap (plan only)

**Status:** Planning — no implementation in this doc.  
**Context:** Moving from formula-heavy `sheet-products.csv` + **Batch run = GO** to **portal + `sheet-first-test-row.csv`** (values, not formulas). Recent pain: product appeared in **Shopify** while **sheet** looked empty/stuck; taxonomy/collection/type logic feels split across lookup tabs and unclear vs UI.

---

## 1. North-star objectives (do not lose these)

| # | Objective | Success looks like |
|---|-----------|-------------------|
| O1 | **Google Sheet is the contract** between portal, n8n, and humans | Every Run leaves a **traceable row**: inputs → scrape → AI → QA → **Shopify Product URL** |
| O2 | **Portal reflects sheet truth**, not n8n canvas | UI completes when sheet row is **complete** (or shows **partial** + clear “still running”) |
| O3 | **One product URL → one logical product** in Shopify | Re-run **updates or replaces** the same store listing, not silent duplicates |
| O4 | **Lookups drive category, collection, variants, prompts** consistently | Same URL gets same **Product category**, **Collection**, **Variant preset**, **Prompt ID** whether from portal prep or sheet formulas |
| O5 | **Shopify Standard Taxonomy (GID)** + **collection membership** are explicit | Team knows which column wins: **Product category** vs **Collection** vs **Shopify Category** |
| O6 | **Two operator modes stay documented** | **Portal** (webhook + optional RETRY) vs **Batch** (GO + schedule) vs **manual sheet edit** (trigger) |

If O1 breaks (Shopify yes, sheet no), treat as **P0 bug** — automation is untrustworthy for ops and QA.

---

## 2. Incident pattern to track (bug report template)

**Title:** Render portal Run — Shopify product created/updated, master sheet row not updated (or UI stuck).

| Field | What to capture |
|-------|------------------|
| **Product URL** | Exact URL in portal |
| **Sheet row #** | Master_Sheetv1 row for that URL |
| **Portal job id** | From network tab / Postgres |
| **n8n execution id(s)** | Count (1 vs 2+), duration, failed node if any |
| **Sheet columns filled** | Vendor, Scrape Status, Title, Shopify Product URL, Batch run |
| **Shopify** | Product URL/handle in admin — new vs update |
| **Env** | Same `GOOGLE_SHEETS_ID` on Render + n8n; tab `Master_Sheetv1!A:BF` |
| **Triggers active** | Portal webhook only vs Sheets trigger also on |

**Likely classes (for triage, not blame):**

1. **Wrong sheet/tab/id** — n8n writes elsewhere; portal polls empty row.  
2. **Validate skip** — row considered “done” (old QA/Shopify URL); short green execution.  
3. **Dual trigger race** — sheet clear vs n8n write interleaving.  
4. **Update path writes Shopify but sheet node failed** — partial workflow success.  
5. **Portal “complete” rules** ≠ operator expectation — Shopify exists but column formula/URL not read.

---

## 3. Current architecture (as built today)

```text
                    ┌─────────────────┐
  Product tab ─────►│ Render portal   │
                    │ prepare sheet   │
                    │ webhook POST    │
                    └────────┬────────┘
                             │
         ┌───────────────────┼───────────────────┐
         ▼                   ▼                   ▼
   Google Sheet         n8n Cloud           Shopify Admin
   (Master_Sheetv1)     (3 triggers)        (draft product)
         ▲                   │
         └──── sheet updates ┘

Portal reads sheet only (poll 3s). It does not watch n8n Executions.
```

**n8n entry points (same workflow):**

| Trigger | When | Row selection |
|---------|------|----------------|
| **Portal Webhook** | Render Run | URL match in Batch route |
| **Google Sheets Trigger** | Product URL cell change | Validate picks row(s) |
| **Schedule batch** | ~every 5 min | **Batch run = GO** only |

**Portal prep (Render):** clears output columns; fills lookups from repo CSVs; sets **Batch run = RETRY** to force re-processing.

**Legacy sheet model:** `sheet-products.csv` row 2+ uses **formulas** pulling LookupTables, PromptLibrary, VariantLibrary, DisclosureLibrary.  
**New portal model:** `sheet-first-test-row.csv` = **values**; portal writes equivalents before n8n.

---

## 4. Lookup inventory (one-by-one audit checklist)

Use this table in a working session: for each source, record **inputs used**, **outputs**, **portal parity?**, **n8n/sheet formula parity?**, **gap for title/description/image**.

| Source file / tab | Purpose | Primary inputs | Outputs (sheet columns) | Used pre-scrape (URL only)? | Used post-scrape (title/desc)? | Portal mirrors? |
|-------------------|---------|----------------|-------------------------|----------------------------|-------------------------------|-----------------|
| `lookup/lookup-vendor-domain-map.csv` | Brand | domain in URL | **Vendor** | Yes | No | Yes (portal data/) |
| `lookup/lookup-product-type-map.csv` | Internal category path | keyword + gender + URL path | **Product category**, **Variant profile**, collection hint | Yes | Formulas also use Title+Description | Partial (URL hints only) |
| `lookup/lookup-collection-map.csv` | Store collection handle | keyword + gender | **Collection** | Yes | Formulas use URL+Title+Desc | Partial |
| `lookup/lookup-shopify-collections.csv` | Collection GID checklist | handle | n8n GraphQL collect | Indirect | — | No (n8n/org script) |
| `lookup/shopify-taxonomy-gids.json` | Standard taxonomy GIDs | keyword → GID | **Shopify Category** (via n8n ORG rules) | No (needs category text) | Title/category rules in n8n JS | No in portal prep |
| `sheet-prompt-library.csv` / **PromptLibrary** tab | AI instructions | **Prompt ID** | Prompt Title…Category | Prompt ID from category/URL | Could refine from scrape | Yes (prompt text) |
| `sheet-variant-library.csv` / **VariantLibrary** tab | Sell options | **Variant profile** or preset id | Option 1–3 names/values | Yes (from profile) | Colors from scrape column T | Yes (preset) |
| `sheet-disclosure-library.csv` | Care/fit text | category keywords | **Disclosure preset ID**, **Disclosures** | Formulas | Formulas use title/desc | Cleared on portal run; refill in n8n |
| `sheet-lookup-tables.csv` / **LookupTables** tab | Combined maps for formulas | — | Feeds product row formulas | Via formulas | Via formulas | Replaced by portal static write |

**Formula gap (important):**  
`sheet-products.csv` formulas concatenate **`$A2 & " " & $N2 & " " & $O2`** (URL + Title + Description) for keyword match. **Portal prep only sees URL** until scrape fills Title/Description. So **pre-scrape** category/collection can be **weaker** than the old sheet-only workflow until a **second pass** runs after scrape.

---

## 5. Three different “category” concepts (keep separate)

| Concept | Sheet column | Shopify field | Consumer |
|---------|--------------|---------------|----------|
| **Internal merchandising path** | **Product category** | `product_type` (legacy string) | AI prompts, SKU prefix, disclosures |
| **Store navigation bucket** | **Collection** (handle) | Collection membership (e.g. `mens-shirts`) | Merchandising on storefront |
| **Standard Product Taxonomy** | **Shopify Category** (GID) | `category` via GraphQL `productSet` | Shopify admin “Category”, markets, SEO structure |

**Today (workflow):**  
- **Collection** handle from lookup maps.  
- **Taxonomy GID** from `ORG.TAXONOMY_RULES` + `shopify-taxonomy-gids.json`, often using **title + product category** after AI/scrape — see `docs/SHOPIFY-TAXONOMY.md`.  
- **Product category** from lookup (URL) or scrape.

**Risk:** Portal sets **Product category** + **Collection** early; taxonomy node may **re-derive** from AI title and disagree → confusing QA and admin UI.

**Plan direction:** Define a **single decision order** (document only):

1. Manual override: **Shopify Category** GID on sheet (if filled, wins).  
2. Else: map **Product category** path → taxonomy keyword → GID from JSON.  
3. Else: fallback rules on **AI Title** (existing ORG.TAXONOMY_RULES order).  
4. **Collection** always from **collection_map** with post-scrape refresh optional.

---

## 6. Batch run vs portal (operator playbook)

| Control | Portal path | Batch / schedule path |
|---------|-------------|------------------------|
| **Batch run** | `RETRY` on Run (portal) or empty (manual) | `GO` on rows to queue |
| **Trigger** | Webhook (+ avoid Sheets trigger if possible) | Schedule + GO |
| **Throughput** | One URL per Run | One row per schedule tick |
| **Use when** | Ad-hoc adds from Render UI | Bulk backlog in sheet |

**Recommendation (process):** For portal-first ops, **deactivate Google Sheets trigger**; rely on webhook + RETRY. Keep schedule for bulk **GO** rows only.

---

## 7. Same URL again — intended semantics (product + sheet)

| Layer | Intended behavior (target) | Verify in n8n today |
|-------|---------------------------|---------------------|
| **Sheet row** | Same URL → **same row**; outputs cleared; inputs/lookups refreshed | Portal prepare |
| **n8n Validate** | **RETRY** / empty scrape → not “done” | RETRY on portal run |
| **Shopify** | **Update existing** by handle / metafield `source_url` / SKU — **not** new draft every time | **Audit workflow** — may still **create** new; document actual behavior |
| **Portal UI** | Show last **sheet** state; label “Updated in Shopify” when URL/handle matches | Partial product + complete rules |

**Open product question for dev phase:** What is the **canonical idempotency key**? Options: `Source Product URL`, internal SKU, Shopify handle, gid stored on sheet.

---

## 8. UI/UX clarity plan (no new features listed as built — design targets)

| Screen / moment | User should understand |
|-----------------|------------------------|
| **Before Run** | “We will rewrite this URL’s sheet row and call n8n.” |
| **Immediately after Run** | “Webhook sent at … — open n8n Executions” (not live on Editor). |
| **While waiting** | Sheet row found? → show Vendor; scrape pending vs failed. |
| **Partial preview** | Title/scrape visible → preview even before Shopify URL. |
| **Done** | Sheet **Shopify Product URL** + link; “Same URL re-run = update path” (once defined). |
| **Connect tab** | Sheet id, tab name, trigger policy reminder. |

**Copy to avoid:** Implying portal streams n8n node-by-node on the canvas.

---

## 9. Solving “title + description + image → taxonomy + type + collection” (phased plan)

### Phase A — Lookup audit (1 workshop)

- Walk each file in §4; mark **pre- vs post-scrape** inputs.  
- Export 10 real URLs (men shirt, men jean, women dress, etc.); compare **formula row** vs **portal prep row** vs **after scrape**.  
- Document mismatches in a spreadsheet (not code).

### Phase B — Two-pass lookup policy (design)

| Pass | When | What updates |
|------|------|----------------|
| **Pass 1** | Portal prep / empty scrape | Vendor, coarse **Product category**, preset **Collection**, variants, **Prompt ID** |
| **Pass 2** | After scrape (+ optional vision labels) | Refine category, collection, disclosure, **taxonomy keyword** |

Pass 2 can live in **n8n Code** (today) or future portal re-write — decision later.

### Phase C — Taxonomy matrix (design)

Build a human table (CSV or LookupTables tab):

| Product category prefix | Taxonomy search keyword | Preferred GID | Collection handle fallback |
|-------------------------|-------------------------|---------------|----------------------------|
| Men > Shirts > Linen | shirt / linen | from JSON | mens-shirts |
| Men > Jeans > … | jeans | from JSON | mens-pants |

Align with `shopify-taxonomy-gids.json` and `lookup-shopify-collections.csv`.

### Phase D — Shopify idempotency (design + workflow review)

- Define: create vs update API path.  
- Store **Shopify product gid** on sheet (new column?) for updates.  
- Re-run clears **outputs** but may **retain** gid column for update path.

### Phase E — Trigger & sheet hygiene (ops)

- One trigger strategy per environment (portal vs batch).  
- Row 2–N: values not formulas on master tab for portal users.  
- Formulas remain on **archive** template or separate “formula template” sheet.

---

## 10. What *not* to do (scope guardrails)

- Do not re-import full `sheet-products.csv` data rows onto Master_Sheetv1 (breaks portal clear/write).  
- Do not assume **Batch run** empty and **RETRY** mean the same thing to n8n Validate without checking skip logic.  
- Do not conflate **Collection handle** with **Shopify Category GID**.  
- Do not judge success from Shopify admin alone — **sheet row must match** for portal QA.

---

## 11. Recommended next steps (ordered, still plan-only)

1. **Ops:** Pick trigger policy (portal-only webhook); document in Connect tab copy.  
2. **QA:** Run 3 URLs; fill §2 bug template each time; confirm sheet + Shopify + execution align.  
3. **Data:** Phase A lookup audit table (§4).  
4. **Product:** Agree idempotency key for same URL (§7).  
5. **Taxonomy:** Phase C matrix workshop with `SHOPIFY-TAXONOMY.md` + sample AI titles.  
6. **Dev (later):** Pass 2 lookup, gid column, UI state machine — only after 1–5 signed off.

---

## 12. Related docs

- `docs/SHEET-FIRST-TEST.md` — portal test + troubleshooting  
- `docs/SHEET-KEYS-REFERENCE.md` — column meanings  
- `docs/LOOKUP-SHEETS-GUIDE.md` — LookupTables tab  
- `docs/SHOPIFY-TAXONOMY.md` — GID fetch/sync  
- `docs/SHEET-COLUMNS-AND-BATCH-GUIDE.md` — batch GO + skip logic  
- `sheet-first-test-row.csv` — value-based seed row  
