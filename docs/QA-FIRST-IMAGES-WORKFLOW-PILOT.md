# QA-first images workflow (n8n pilot)

Production workflow `PortalShopiProAddV5.10.7.json` runs **Photoroom / vision / mannequin before QA**, so **QA FAIL** still burns image and listing credits.

This pilot file changes order only:

| Phase | When | What runs |
| --- | --- | --- |
| Copy | After scrape until QA pass | **Active product row** → listing **vision only** → AI listing + overlap + QA (no Photoroom/mannequin) |
| Images | **Only after QA ≥ 90** | Re-read sheet → **Active product row** → **Has product image?** → Photoroom → mannequin → Shopify |
| Fail | QA fail | Sheet `QA Status` updated; **no image nodes** |

## Files

| File | Role |
| --- | --- |
| `PortalShopiProAddV5.10.7.json` | Production — **do not change** for this test |
| `PortalShopiProAddV5.10.7.qa-first-images.json` | Pilot — import in n8n |
| `scripts/build-qa-first-images-workflow.py` | Regenerate pilot from production + `scripts/n8n-qa-first-image-stub.js` |

## Import in n8n

1. **Workflows** → **Import from file** → choose `PortalShopiProAddV5.10.7.qa-first-images.json`.
2. Open the imported workflow (name ends with **`qa-first-images (pilot)`**). Read the sticky note at the top of the canvas.
3. Confirm **Google Sheets** and **credentials** match your production workflow (same sheet IDs are embedded).
4. **Activate** only if you want sheet-trigger runs; for portal tests, a **manual execute** or **portal webhook** pointing at this workflow is enough.

## Test through the portal (before any UI copy changes)

1. In n8n, copy the **production** webhook URL pattern but use this workflow’s **Execute workflow / Webhook** node URL (or temporarily swap the URL the portal calls — env-specific).
2. Run one product from the Product tab with a URL you know can **PASS** and one you expect **FAIL**.
3. On **FAIL**: confirm sheet shows QA fail and **Generated Image URL** / mannequin columns stay empty or `PENDING_QA`; portal should behave like today (no new user messages yet).
4. On **PASS**: confirm image columns fill **after** QA, then Shopify draft URL appears.

## After the meeting

If the pilot behaves well:

- Promote wiring into production JSON (or merge builder into release process).
- Then update portal run-stage copy / alerts (`docs/PRODUCT-TAB-RUN-MESSAGES.md`).

If not: deactivate/delete the n8n import; production file and portal UI stay unchanged.

## Why skips caused extra COPY_FAIL

The first pilot revision jumped straight from scrape to **AI write listing** without **Analyze image**. Listing then leaned on scraped Title/Description and echoed competitor phrases (e.g. Everlane henley: “three-quarter raglan sleeves”, “six-button placket”) → **FAIL_COPY** even when production passed.

The pilot runs **listing vision before Photoroom**: **QA-first listing copy only?** (true) → vision → listing; (false) after QA pass → **Has product image?** (production image path). **Mannequin** is not wired as a parallel sibling of listing on the same vision hop — it runs only on the post-QA Photoroom → Analyze → **QA-first copy phase?** false branch.

**n8n error “AI write listing hasn't been executed”:** the old IF checked `$json.qa_first_copy_phase` after Analyze, but vision output drops that flag — the run jumped to mannequin first. Re-import the latest pilot JSON after #257 (or rebuild with `build-qa-first-images-workflow.py`).

**Sheet flips pass → fail with “6 items” on listing nodes:** listing was fanning out to multiple items; **Single listing item** (Limit 1) + `runOnceForAllItems` on overlap now write QA once per run.

**Everlane raglan henley FAIL_COPY:** model copied “three-quarter raglan sleeves and a six-button placket” (8 words). Portal lookup adds extra henley copyFacts; re-check URLs from the Product tab after deploy so Prompt Description refreshes.

**FAIL 85 with overlap OK (e.g. Universal Standard Dakota dress):** one listing scored &lt;90 — not a copy overlap fail. Re-import fixes pass→fail **only** when multiple items raced on the sheet; tune prompts via portal Check URLs for product-specific copyFacts.

## Why pilot QA can fail when production “passed”

The pilot uses the **same** overlap thresholds and QA ≥90 gate as `PortalShopiProAddV5.10.7.json`. It is **not** a stricter scorer.

| Difference | Effect |
| --- | --- |
| **Order** | Pilot runs **vision → listing → QA** before spend on mannequin. Production ran **images first**; you may be comparing different runs or SKUs. |
| **Long sustainability scrapes** | Everlane “Did You Know?” blocks tempt the model to copy certification phrases → **FAIL_COPY** (e.g. GRS + Good Cashmere Standard chains). |
| **Readable Everlane slugs** | URLs like `womens-cashmere-boxy-crew-sweater-*` used to skip Everlane **sweater copyFacts** (only `f-swtr-*` did). Fixed in portal lookup — **Check URLs** after deploy. |
| **Parallel listing items** | Fixed with **Single listing item** (#258) after re-import. |

To compare fairly: run the **same URL** on production vs pilot after re-import; or treat pilot failures as real copy/QA issues to fix (prompts), not a broken workflow.

**Overlap always vs competitor:** `Check text overlap` compares the new listing to **Source Title / Source Description** (scrape), never generated **Title / Description** columns. Scrape writes Source columns from competitor text only. Re-runs with **RETRY** need Source columns filled — if missing, re-scrape once.

**Glued Product URL** (two `https://` in one cell): portal and validate now keep the **first** URL only; fix the sheet cell to a single URL.

**Sheet trigger loop:** trigger watches **Product URL** column. Avoid editing that column after PASS; use portal re-run (webhook) instead of duplicating URLs in the sheet.

**PASS 90 then FAIL 80 in the same run (Everlane pant / `RETRY`):** after QA pass, **Re-read sheet row → Active product row** re-entered the pilot stub, which always set `qa_first_copy_phase: true`, so the workflow ran **listing + QA again** in one execution and the last write (often score 80) overwrote PASS. Re-import after fix: stub skips copy when sheet is **PASS ≥90** and routes to **mannequin/Photoroom**; **Collapse listing items** + cleared **Batch run** on pass reduce duplicate QA runs.

## Rebuild pilot JSON from `main`

```bash
python3 scripts/build-qa-first-images-workflow.py
```

Commit the updated `PortalShopiProAddV5.10.7.qa-first-images.json` when production workflow changes materially.