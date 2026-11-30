# Plan: Sheet failure analytics & preload review (no code yet)

**Goal:** Help operators **see failed runs together**, **sort them by cause**, and **copy or export** the right fields in one step — so lookup tables, prompts, and presets get updated faster. This is a **portal product feature** (copy, export, filters, clusters), not a workflow that mentions external tools.

**Not in scope v1:** Changing n8n QA math; auto-editing lookup data without human review.

**Source of truth for failure review:** **Postgres** (`run_sheet_snapshots` + `product_jobs`), not Google Sheet. The sheet is the live pipeline bus; History snapshots are the **timestamped record** of what actually ran. Quality / export reads **snapshots only** — no “re-export whole sheet” each time.

---

## 0. Product UX principles (what users see)

| Principle | Implementation |
|-----------|----------------|
| **Neutral language** | UI says *QA result*, *preload*, *source vs generated*, *issue type* — not agent names or “fix with AI”. |
| **Copy first, export second** | Primary actions: **Copy selected rows**, **Copy cluster summary**, **Download CSV/JSON**. No extra steps to analyse a batch of failures. |
| **Same data you already trust** | Fields already stored in **History payload** (Tier A–B in §3). Optional sheet export only for ad-hoc offline work — not the default path. |
| **Faster than scrolling the sheet** | Group repeats (same vendor + prompt + QA pattern); open one drawer with side-by-side titles and QA notes. |
| **Optional depth** | Summary cards for leadership; full table + export for ops — one tab, two densities (collapse cards). |

**Tab name (user-facing):** **Quality** or **Issues** (subtitle: *Failed & review runs*). Internal engineering doc can still call it Insights.

---

## 1. Your sample rows — how we’d classify them

| URL / case | Preload (KMS) | QA | Verdict |
|------------|---------------|-----|---------|
| Universal Standard **crewneck-cardigan** | `womens-sweater-qa90`, Women > Sweater, **uk-sweaters**, title prefill “Slim **Cashmere Crew**…” | **FAIL_COPY** 50, 57% title overlap | **Mixed:** Source is **button cardigan**; slug/title say crew+cardigan; prompt forbids “cardigan” on crew pullovers → model writes “crew”, QA also flags copy overlap. **KMS + prompt conflict**, then copy. |
| Fashion Nova **rigid jean** | `mens-jeans-qa90`, Men > Jeans > Straight, **uk-jeans**, numeric variants | **PASS** 90, Shopify LIVE | **Good:** URL + category + prompt + variant preset aligned; QA paraphrase OK. |
| Everlane **f-t-prb-hnly-ls** (henley) | `womens-tee-qa90`, Women > **T-Shirt**, **uk-tees** | **FAIL** 85 (not FAIL_COPY) — wrote generic tee; source is **Luxe Rib Henley** | **KMS misroute:** `f-t-` + `hnly` should not be plain tee; need henley → tops or dedicated tee prompt with henley facts. |
| Everlane henley **wine** (repeat) | same tee bucket | **FAIL** 85 — missing rib/henley/placket detail | Same KMS root; secondary **prompt accuracy** failure. |

**Takeaway:** Same sheet columns support both stories; analysis must **split cause** before you touch KMS.

---

## 2. Failure taxonomy (every row gets one primary + optional secondary)

| Code | Meaning | Who fixes | Example |
|------|---------|-----------|---------|
| **KMS_ROUTE** *(UI: Preload mismatch)* | Wrong Prompt ID, Collection, Product category, or Variant preset **before** or at run start | Lookup CSVs, vendor slug rules, preset library | Henley → `womens-tee-qa90` |
| **KMS_CONFLICT** *(UI: Conflicting setup)* | Preload fields disagree with each other or with scrape title | Hint rules + prompt library alignment | US cardigan: sweater QA + “no cardigan” + source says cardigan |
| **COPY_FAIL** *(UI: Copy too similar)* | QA **FAIL_COPY** / high overlap; preload likely OK | Prompt Description, copyFacts, QA thresholds | US cardigan 57% Jaccard |
| **ACCURACY_FAIL** *(UI: Content accuracy)* | QA **FAIL** (not copy) — wrong garment story | Preload and/or prompt facts | Henley described as plain crew tee |
| **SCRAPE_VARIANT** | Empty/wrong sizes, scrape status odd | Scrape + variant builder (n8n), not KMS maps | `[]` variants when site has sizes |
| **PUBLISH** | QA pass but no Shopify / ImgBB | Infra, not KMS | (not in your samples) |
| **PASS_GOOD** | PASS + DONE + Shopify URL | None — **golden examples** | Fashion Nova jeans |

Optional tag: **RETRY** rows = same URL worth grouping (regression detection).

---

## 3. Variables that matter for KMS (priority order)

### Tier A — always in analysis export (drive routing)

| Field | Why |
|-------|-----|
| **Product URL** | Slug tokens (Everlane `f-t-`, `hnly`, `cardigan`, `jean`) |
| **Vendor** | Domain maps, brand-specific hints |
| **Product category** (portal Type) | Taxonomy + prompt resolver |
| **Collection** | Must match garment (tees vs sweaters vs bottoms) |
| **Prompt ID** | Which QA/copy template ran |
| **Variant preset ID** | uk-tees vs uk-sweaters vs uk-jeans (silent killer) |
| **Variant profile** | clothing_alpha vs clothing_numeric |

### Tier B — prove misroute vs copy (compare at run time)

| Field | Why |
|-------|-----|
| **Source Title** (scrape) | Henley vs Tee; Cardigan vs Crew |
| **Source Description** (scrape) | Store type, fabric, closure facts |
| **Generated Title** | What QA judged |
| **QA Status** | PASS / FAIL / FAIL_COPY / NEEDS_REVIEW |
| **QA score** | Severity |
| **QA Issues** (text) | Jaccard, “invented specs”, category lines |
| **Audience / gender** | Women vs infer |

### Tier C — context for export bundles, not always preload

| Field | Why |
|-------|-----|
| Prompt Title / Description (snapshot on row) | copyFacts already applied? |
| Shopify Category GID, Tags | Post-QA alignment |
| Scrape Status, variant JSON snippet | Scrape lane |
| Batch run, RETRY, portal job id | Grouping |

**Rule of thumb for “feed KMS”:** If changing **Prompt ID / Collection / category / variant preset** would have changed the outcome → **KMS_ROUTE**. If only **wording** would change → **COPY_FAIL** / prompt text, not collection map.

---

## 4. When are we “in good shape”?

| Signal | Why it’s good |
|--------|----------------|
| **PASS** + **DONE** + **Shopify Product URL** | End-to-end proof (jeans example) |
| **PASS** + taxonomy line in QA Issues (“Category set: gid…”) | Type matches Shopify |
| Preload **Prompt ID** matches garment in **Source Title** (henley → not tee) | KMS coherent |
| **FAIL_COPY** only, with **correct** Prompt ID/Collection | KMS OK; tune prompt/copyFacts (cheaper fix) |
| Batch **Check** matches final run preload | No surprise drift |

**Golden row set:** Maintain ~10 **PASS** URLs per major lane (men’s jeans, women’s tee, women’s sweater, women’s pants, men’s shirt) as regression anchors.

---

## 5. New portal tab — naming and purpose

**User-facing name:** **Quality** (subtitle: *Failed & review runs*)

**Why a new tab (not only History):**

| History (today) | Quality (proposed) |
|-----------------|---------------------|
| One run at a time | **Many failures in one view** |
| Scroll for QA text | **Grouped** by vendor + prompt + issue type |
| Copy field-by-field on Product tab | **One-click** copy/export for selection or whole cluster |

**Relation to existing tabs:** History = audit log; Analytics = volume/timing; **Quality** = **failed-case review + export**.

### v1 actions (top of tab — speed-first)

| Action | What it copies / downloads |
|--------|----------------------------|
| **Copy failed rows (TSV)** | All visible failed rows: Tier A + B columns (URL, vendor, category, collection, prompt, preset, QA, score, issues, source title, generated title). Paste into sheet or ticket. |
| **Copy cluster summary** | Plain-text block per group: count, issue type, shared preload, example URLs, QA excerpt, source vs generated one-liner. |
| **Download JSON** | Machine-readable `failed-runs-YYYYMMDD.json` (same fields + run id / finished time). |
| **Download CSV** | Same as TSV for Excel users. |

No buttons or copy that reference external assistants — only “Copy”, “Download”, “Open in History”.

### v1 layout

1. **Filters:** date range, vendor, QA status (FAIL / FAIL_COPY / NEEDS_REVIEW), Prompt ID, batch-only, RETRY-only.  
2. **Summary strip (optional collapse):** pass rate, fail count by issue type (friendly labels from §2).  
3. **Grouped table:** default group = **vendor + Prompt ID + issue type**; expand to show URLs.  
4. **Row / cluster drawer:** Source title vs generated title; QA issues; preload fields; **Copy this row** / **Copy group**.  
5. **Mark reviewed** (local or DB flag, optional): hide from default filter so the queue stays short.

---

## 6. Export formats (portable, tool-agnostic)

**Cluster summary (clipboard)** — what ops need to hand to engineering without opening ten History rows:

```text
Issue group: Content accuracy · Everlane · womens-tee-qa90
Runs: 2 · Retry: yes
Preload: Collection womens-tees · Preset uk-tees · Category Women > T-Shirt
Source pattern: "Luxe Rib Henley" (button placket, rib knit)
Generated pattern: generic long-sleeve crew tee
QA: FAIL 85 — material/style mismatch
URLs:
  https://www.everlane.com/products/f-t-prb-hnly-ls-blu
  https://www.everlane.com/products/f-t-prb-hnly-ls-wine
Suggested focus: routing / prompt facts for henley (not plain tee)
```

**JSON row shape (each item in export):**

- `runId`, `finishedAt`, `productUrl`, `vendor`
- `preload`: `{ promptId, collection, category, variantPreset, variantProfile }`
- `qa`: `{ status, score, issuesText }`
- `compare`: `{ sourceTitle, sourceDescriptionSnippet, generatedTitle, generatedDescriptionSnippet }`
- `issueType`: internal code + `issueTypeLabel` for UI
- `clusterKey`: stable string for grouping

**Workflow:**

1. Operator filters failures in **Quality** → **Copy failed rows** or **Download JSON**.  
2. Engineering updates lookup CSVs / prompts / presets; re-runs URLs from the export.  
3. Operator marks group **reviewed** or confirms PASS on golden URLs in History.

**Optional later:** write `Issue type` or `Reviewed` back to sheet — only if team wants sheet-side tracking; portal DB can store the same without widening Master_Sheetv1.

---

## 7. Auto-classification rules (v1 heuristics — plan only)

Simple rules engine on exported row (no ML):

| If | Then primary cause |
|----|-------------------|
| QA contains `FAIL_COPY` or overlap ≥ 45% | COPY_FAIL |
| QA FAIL and Prompt ID is `*-tee-*` but source title matches `henley|cardigan|blazer` | KMS_ROUTE |
| Prompt sweater + source `cardigan|button` + generated lacks cardigan | KMS_CONFLICT |
| Variant preset `uk-shirts` + category contains `Pant` | KMS_ROUTE |
| PASS | PASS_GOOD |
| Variants empty + scrape SCRAPED | SCRAPE_VARIANT |

Confidence: **high / medium / low**; low → operator picks issue type in drawer before export.

---

## 8. Phased delivery

| Phase | Deliverable |
|-------|-------------|
| **0** | This doc + manual sheet pivot (QA Status × Prompt ID) until portal ships |
| **1** | ✅ History API + `scripts/export-failed-runs.ts` → JSON + CSV + cluster summary (`/api/runs/failed-export`) |
| **2** | ✅ Portal **Quality** tab (`/quality`): filters, clusters, copy TSV/summary, download JSON/CSV |
| **3** | Auto issue type, “mark reviewed”, golden URL checklist per prompt lane |
| **4** | Optional: sync `Issue type` / `Reviewed` to sheet or internal ticket |

---

## 9. Immediate actions from your paste (no code)

1. **Everlane henley cluster** — KMS: route `hnly` / `henley` off `womens-tee-qa90`.  
2. **US cardigan** — KMS: resolve crew-vs-cardigan (sweater QA + product type Cardigan vs Crew); prompt: allow factual “cardigan” when source has button-up; separate copyFacts for FAIL_COPY.  
3. **Keep FN jeans** in golden set for men’s numeric variants + PASS narrative.

---

## 10. Postgres-first rules (do not re-learn old failures)

You already fixed many issues; old FAIL rows on the sheet or old snapshots must **not** flood the review queue.

| Rule | Behaviour |
|------|-----------|
| **Latest wins** | For each **normalized product URL**, use only the **newest** `RunSheetSnapshot` for QA / preload / export. |
| **Resolved = gone from queue** | If latest snapshot is **PASS** (and optional Shopify URL), do **not** show in Quality “failed” list — even if an older snapshot failed. |
| **No sheet pull for analytics** | Quality tab calls `/api/runs/history` (and detail by id). Sheet sync stays for **Run in progress**, not for weekly failure review. |
| **Golden set from PASS snapshots** | “Known good” URLs = Postgres rows with `qaStatus` PASS (+ Shopify URL). Export once; reuse for regression after lookup edits — not re-pasted sheet blocks. |
| **Regression only after KMS change** | When `LookupDataset.updated_at` (or deploy) moves, highlight URLs that **failed again** on a run **after** that time, or re-run checklist hits FAIL. Old FAIL stamps before the fix stay in History for audit, not in “action required”. |
| **Clusters dedupe by key** | Group latest-per-URL rows by `clusterKey` (vendor + prompt + issue type). Count = **current** failures, not lifetime FAIL count. |

**What you are doing now (operational):**

1. New failures appear when a **new run** finishes → snapshot written → latest URL state updates.  
2. Quality shows **only URLs whose latest snapshot is non-PASS** (plus optional NEEDS_REVIEW toggle).  
3. Copy/export is from **those snapshot payloads** (same shape Product tab / History already use).  
4. After lookup/prompt fix + re-run → new PASS snapshot → URL drops off the fail queue automatically.

No re-training on ancient sheet rows; Postgres timeline is the memory, **current head** is the worklist.

---

## 11. Open questions for team

1. Is **NEEDS_REVIEW** blocking publish or acceptable for demo?  
2. Include **batch peek-only** rows (never ran) in Quality, or **snapshots only**? (Recommend: snapshots only.)  
3. Exec view: redacted URLs OK?  
4. Persist **“reviewed”** on snapshot/job vs derive purely from latest QA?

---

*Next step when you approve plan: Phase 1 export from History API + `failed-runs.json` (latest-per-URL).*