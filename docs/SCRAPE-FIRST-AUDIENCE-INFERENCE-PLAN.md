# Scrape-first audience & lookup inference (plan only)

**Status:** Planning — no implementation yet.  
**Goal:** Batch 10–50 competitor URLs from the portal **without** picking Men / Women / Kids per URL. When URL path does not reveal audience, **infer gender, product type, collection, and variant strategy from scrape + vision + listing text**, then drive lookups and Shopify organization consistently.

---

## 1. Problem (today’s bottleneck)

| Layer | Behavior today | Batch pain |
|--------|----------------|------------|
| **Portal** | `Auto (URL)` blocks Run if URL has no `/men/`, `/women/`, `/kids/` | Operator must click gender 10–50 times |
| **Lookup enrich** | Vendor / type / collection / taxonomy rows are **filtered by gender** from URL or manual choice | Wrong or empty gender → wrong collection (e.g. dress → `mens-shirts`) |
| **n8n scrape** | Strong **code** extractors (Shopify JSON, JSON-LD, OG, variants) | `product_category`, `vendor`, sizes/colors often present **before** AI |
| **Analyze image** | `gpt-4o` returns `gender`, `product_type`, `color`, `material` | Used mainly for **copy/QA**, not wired back into lookup columns early |
| **Sheet** | Lookup columns often set **at portal prep time** (before scrape) | Stale or URL-only guesses; scrape never “promotes” better facts |

**North star:** One URL in → system fills **audience gender + product family + collection + variant plan** from **evidence**, with confidence scores and safe fallbacks—not from URL regex alone.

---

## 2. Design principles

1. **Evidence stack, not a single guess** — Combine independent signals; never let one weak signal override strong scrape JSON.
2. **Scrape before lookup lock-in** — For batch/portal Run, treat portal prep as **minimal** (URL, SKU, RETRY, optional title hint); run **inference after scrape** (and optionally after vision) before AI listing and Shopify build.
3. **Sheet remains contract (O1)** — Write inferred fields to named columns (`Audience gender`, `Inference confidence`, `Lookup source`) so ops can audit and override one row without redeploy.
4. **Fail loud, not silent** — Low confidence → `NEEDS_REVIEW` or QA cap, not wrong `mens-*` collection.
5. **Same rules in portal batch and n8n** — One shared “inference spec” (later: shared JS module like scrape extractors), not duplicate logic in portal CSV vs n8n Code nodes.

---

## 3. Signal inventory (what you already have)

Use these in a **fusion layer** (weighted votes + rules):

| Signal | Source (current workflow) | Typical strength | Fields |
|--------|---------------------------|------------------|--------|
| **A. URL path** | Portal + `detectGenderFromUrl` | High when present | men / women / kids |
| **B. Shopify / scrape category** | `product_type`, breadcrumbs, JSON-LD | High on Shopify JSON path | e.g. “Women’s Jeans”, “Dresses” |
| **C. Scrape title + description** | Apply scraped data, Source Title | Medium–high | “Women’s …”, “Men’s …”, plus product nouns |
| **D. Variant matrix** | Scraped sizes/colors JSON | Medium | Women’s numeric 00–24 vs men’s waist×length |
| **E. Vision analyze** | `Analyze image` node (`gpt-4o`, low detail) | Medium for gender & garment type | `gender`, `product_type` in JSON |
| **F. Vendor + domain map** | Lookup CSV / DB | Low–medium default gender per brand | Some brands are women-only DTC |
| **G. Competitor title hint** | Portal optional input | Medium when operator pastes | Disambiguates ambiguous URLs |
| **H. Collection handle on competitor** | Rare scrape fields | Low | Sometimes path or collection name |

**Rule of thumb:** A + B agree → auto-run batch. A missing but B + C + E agree → auto with logged confidence. Any conflict (B says Women, E says Men) → `NEEDS_REVIEW` or second-pass mini prompt on **gpt-4o-mini** (text-only arbiter, cheap).

---

## 4. Target outputs (one row, one inference record)

After inference, the engine should set (sheet + internal row JSON):

| Output | Used for |
|--------|----------|
| **`audience_gender`** | `men` \| `women` \| `kids` \| `unisex` (optional) |
| **`gender_confidence`** | 0–100 |
| **`gender_sources`** | e.g. `url+scrape_category+vision` |
| **`product_family`** | jeans, dress, shirt, shoes, bag, … (lookup type map key) |
| **`collection_handle`** | `womens-bottoms`, `mens-outerwear`, … |
| **`variant_strategy`** | `scrape_matrix` \| `portal_preset` \| `hybrid` |
| **`taxonomy_hint`** | Apparel leaf / Shopify GID suggestion |
| **`inference_status`** | `ok` \| `review` \| `failed` |

Portal batch UI only needs: **URLs list + optional “default audience if unknown = women”** (org policy)—not per-URL clicks when confidence ≥ threshold.

---

## 5. Proposed n8n engine rearrangement (logical phases)

Current flow is roughly: **validate row → scrape → re-read sheet lookups → image → AI copy**.  
Proposed **reorder** (same nodes, different graph responsibility):

```text
Phase 0 — Row intake (unchanged)
  Validate sheet row → Active product row → Stamp SKU

Phase 1 — Scrape first (unchanged core)
  Route scrape method → Fetch → Prepare page → Apply scraped data
  → Update sheet scraped → Re-read sheet row (formulas only, do not trust stale lookups)

Phase 2 — NEW: Audience & lookup inference  ★
  Code node: buildInferenceInput(row, scrape_context, optional vision if already run)
  Optional: defer vision to Phase 2b if you want gender before Photoroom (see 5.1)
  Code node: fuseSignals → audience_gender, product_family, collection, preset id
  Optional mini LLM: only if confidence < threshold OR conflict
  Update sheet: Audience gender, Product category, Collection, Variant preset ID,
                 Prompt ID (from category+gender), Inference confidence, Lookup source=scrape

Phase 3 — Re-read / overlay lookups
  Re-read sheet after scrape (existing) but merge with inference overrides
  overlaySheetFormulas() must NOT clobber inference columns (extend preserve list)

Phase 4 — Vision & image (may move after inference 2b)
  Download image → Analyze image → merge vision into row if inference was low confidence
  If vision changes gender → optional re-run inference sub-step (single branch)

Phase 5 — AI listing + QA (unchanged)
  AI write listing → overlap → QA ≥ 90

Phase 6 — Shopify build (unchanged)
  Build Shopify product → variants from scrape matrix vs preset per variant_strategy
```

### 5.1 Vision timing choice

| Option | Pros | Cons |
|--------|------|------|
| **Vision before inference** | Gender from image early | Extra cost on rows that fail scrape |
| **Vision after scrape inference, before copy** | Cheaper; scrape often enough | One extra sheet write if vision overrides |
| **Vision only on `review` rows** | Best cost | Slower for edge cases |

**Recommendation:** Scrape-first inference **without** vision; if confidence &lt; 70 or conflict, run **Analyze image** early (branch) then **re-infer**.

---

## 6. Portal batch Run (10–50 URLs) — product behavior

| Step | Today | Target |
|------|--------|--------|
| Input | One URL + gender | Paste **list** or CSV column; optional org default gender |
| Prep | Full lookup enrich from URL/manual gender | **Light prep:** URL, clear outputs, RETRY, optional title hint; **no** gender block |
| Queue | One job / webhook | **Job queue** in Postgres: 10–50 jobs, sequential or limited parallelism (respect n8n + ImgBB) |
| Poll | Per job | Batch dashboard: running / review / complete / failed |
| Ambiguous URL | Block Run | **Allow Run**; inference in n8n Phase 2 |

**Operator override:** Sheet column **Audience gender (manual)** — if set, inference skips gender vote (same as today’s manual picker, but on sheet for batch).

---

## 7. Lookup & variant policy (automation rules)

Document rules the inference Code node (later) must implement—aligned with existing `lookup-enrich` and variant provenance:

1. **Gender**
   - If scrape `product_type` or title contains women/men/kids tokens → map to audience.
   - If vision `gender` disagrees with scrape → lower confidence; if still tied, prefer **scrape variant sizes** (women’s plus sizes) over vision.
   - Unisex / “genderless” streetwear → org default or `unisex` + neutral collection rules.

2. **Product family**
   - Prefer Shopify `product_type` → normalize to lookup **product type map** keyword.
   - Else breadcrumb / title noun extraction (dress, jean, blazer, sneaker).

3. **Collection**
   - Derive from **gender + product family** via collection map CSV (same data as portal).
   - Reject handles that **conflict** with gender (`collectionConflictsWithGender` logic—already in portal enrich).

4. **Variants**
   - If scrape matrix ≥ N variants with size/color → **`scrape_matrix`** (already preferred in provenance work).
   - Else portal preset from **inferred** family (uk-jeans, uk-dresses, …)—not from URL-only guess.
   - Cap REST 100 variants; split or trim with logged warning.

5. **Prompt ID**
   - Select from PromptLibrary by **inferred category + gender** (e.g. `womens-jeans-qa90`), not generic default.

---

## 8. QA and safety gates

| Gate | Action |
|------|--------|
| `gender_confidence` &lt; 60 | Set QA pre-check flag; optional FAIL_COPY prompt “do not invent gendered terms” |
| Collection / gender conflict | Block Shopify create; sheet `Scrape Status` = `NEEDS_REVIEW` |
| Inference changed gender after portal prep | Write audit column; History snapshot includes `inferenceRecord` |
| Batch run | Stop queue on P0 sheet write failure (existing O1) |

---

## 9. Implementation phases (when you leave “plan only”)

| Phase | Scope | Outcome |
|-------|--------|---------|
| **P0 — Spec & columns** | Sheet columns + preserve list + docs | Auditable inference fields |
| **P1 — n8n inference node** | Code-only fusion (A–D, F); no new LLM | Batch works for 80% Shopify JSON / clear titles |
| **P2 — Vision branch** | Re-infer on low confidence | Ambiguous URLs without portal gender |
| **P3 — Portal** | Remove hard block on ambiguous URL; batch URL list | Operator pastes 10–50 URLs |
| **P4 — Mini arbiter LLM** | gpt-4o-mini only on conflict | Edge cases without full scrape |
| **P5 — Metrics** | `/analysis` by inference source, confidence buckets | Tune weights |

**Shared code:** Add `scripts/n8n-audience-inference.js` (or extend scrape extractors) → inject into workflow like other patches; portal reads same rules for **preview** only (optional).

---

## 10. What we are **not** doing in v1

- Fully unsupervised batch with **zero** human review on first 50 URLs (always allow **review** bucket).
- Replacing PromptLibrary or VariantLibrary sheets—still data-driven, inference only **chooses rows**.
- Gender from URL alone as primary signal when scrape exists.

---

## 11. Success metrics

| Metric | Target |
|--------|--------|
| Batch URLs without manual gender | ≥ 85% auto `audience_gender` with confidence ≥ 70 |
| Wrong collection (gender mismatch) | &lt; 5% on sample of 100 URLs |
| Portal “ambiguous URL” blocks | 0 (inference or review path instead) |
| Operator time per 20 URLs | &lt; 5 min setup (paste list + Run) |

---

## 12. Open decisions (need product call)

1. **Org default gender** when confidence low: block, default to `women`, or send to `review` queue?  
2. **Batch concurrency:** 1 n8n execution at a time vs 2–3 (ImgBB / OpenAI limits).  
3. **Re-scrape on inference change:** If pass 2 changes gender, re-run AI copy always or only if QA would fail?  
4. **Kids** assortment: separate rules or defer until v2?

---

## 13. Related docs & code (today)

- URL gender: `apps/portal/lib/audience-gender.ts`
- Lookup enrich: `apps/portal/lib/lookup-enrich.ts`
- Scrape tiers: `scripts/n8n-scrape-extractors.js`
- Organization / collection: `scripts/n8n-shopify-organization.js`
- Portal automation context: `docs/PORTAL-AUTOMATION-ROADMAP.md`
- Variant provenance: portal + n8n `variant_build_source`

This plan stays **documentation only** until P0 is approved and sheet columns are agreed with ops.
