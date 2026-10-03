# Batch upload (30 URLs), duplicate safety, live progress & multi-tenant sheets — plan

**Status:** Planning — no implementation yet.
**Companion docs:** `SCRAPE-FIRST-AUDIENCE-INFERENCE-PLAN.md` (gender / lookup inference inside n8n), `PORTAL-AUTOMATION-ROADMAP.md` (O1–O6), `BATCH-RUN-GUIDE.md` (today's `Batch run = GO` schedule).

This doc answers, in order:

1. How a user gives us URLs (template → collect → upload).
2. What the portal **strictly** checks before a batch starts (max 30, duplicates, bad URLs).
3. How URLs are sent to n8n (parallel vs controlled) without sheet collisions.
4. What the user sees while a batch runs (live per-URL, not "wait for all 30").
5. How Google Sheets survive **multi-tenant** (agency / tenant ID) without two tenants writing the same row.
6. Phased build order.

---

## 1. Input flow — template, collect, upload

```text
Portal → Batch tab
  [Download template]  →  batch-urls-template.csv  (and .xlsx later)
  user pastes up to 30 competitor URLs into column "Product URL"
  [Upload file]        →  portal parses → validation report (before anything runs)
  [Start batch]        →  only enabled when report has 0 blocking errors
```

### 1.1 Template (v1 — one required column)

| Column | Required | Notes |
|--------|----------|-------|
| `Product URL` | **Yes** | One competitor product page per row |
| `Audience (optional)` | No | `men` / `women` / `kids` — manual override per row; blank = infer (see scrape-first plan) |
| `Title hint (optional)` | No | Same as Product tab competitor title hint |
| `Notes (optional)` | No | Ignored by pipeline; kept for operator |

Rules baked into the template file:

- First row = headers exactly as above (portal matches by header name, not position).
- Rows 2–31 usable → **30 URLs max**.
- A short instructions block **is not** in the CSV (CSV has no comments); we ship a `README` line in the download name and show rules in the UI.

Later: `.xlsx` template with a locked header row and a "Rules" sheet; v1 stays CSV (simple, no extra dependency).

### 1.2 Upload formats accepted

| Format | v1 | Notes |
|--------|----|-------|
| `.csv` | Yes | UTF-8; header row required |
| Paste textarea (one URL per line) | Yes | Same validator; convenient for quick tests |
| `.xlsx` | Later | Needs a parser dependency |
| `.json` | Optional | If accepted: `{ "urls": ["…"] }` — **same 30 cap** and same validator |

> "Strictly first checked the JSON file can run max 30 URLs not more" → the cap lives in **one** server-side validator that every input path (CSV, paste, JSON) goes through. The UI mirrors it, but the server is the gate.

---

## 2. Pre-flight validation (server side, before any job or sheet write)

`POST /api/batches/validate` returns a **report**; nothing is created yet.

| Check | Result type | Behaviour |
|-------|-------------|-----------|
| More than **30** non-empty URLs | **Blocking** | Reject whole upload: "Batch limit is 30 URLs — you uploaded 37. Remove 7 and re-upload." Do **not** silently truncate. |
| 0 valid URLs | Blocking | Nothing to run |
| Not `http(s)://` / unparsable | **Row error** | Row excluded; report shows row number + reason |
| **Duplicate URL inside the upload** (after normalization) | **Row warning → auto-collapse** | Keep first occurrence; mark the others as `duplicate_of_row N`. User sees "3 duplicates removed → 27 will run". |
| URL **already running** in another batch/job (`queued` / `running`) for this tenant | **Blocking for that row** | Excluded with reason `already_running`. Prevents two n8n executions on the same sheet row. |
| URL **finished recently** (has Shopify Product URL / QA PASS) | Warning | Shown as `will_rerun` — user can untick or keep (re-run = RETRY behaviour, same as Product tab) |
| Host blocklist (own Shopify store, localhost, non-product hosts) | Row error | Optional, cheap guard |
| Tenant quota (later) | Blocking | e.g. max 3 concurrent batches per tenant |

**URL normalization** (shared with `normalizeProductUrl` already in `sheet-to-product.ts`): lowercase host, strip `utm_*` / tracking params, strip trailing slash, keep path + variant params that matter (`?variant=` is *kept*, since it can identify a distinct product).

**Why duplicates matter (your concern):** two identical URLs in one batch → portal would append/prepare the **same sheet row** twice and fire n8n twice → two executions fighting over one row → overwritten cells, ImgBB double downloads, possible Shopify duplicate. The validator makes this impossible **before** the sheet is touched; the DB unique constraint (Section 3) makes it impossible even under races.

---

## 3. Data model — batch, items, and the "one URL runs once at a time" rule

New tables (Prisma, Render Postgres):

```text
batches
  id, tenant_id, created_by_qa_user_id, name, status
  (draft | validating | ready | running | paused | complete | failed | cancelled)
  total_count, complete_count, failed_count, review_count
  concurrency_limit (default 3), created_at, updated_at

batch_items
  id, batch_id, tenant_id, position (1..30)
  product_url, normalized_url
  audience_override, title_hint
  status (pending | queued | running | review | complete | failed | skipped)
  job_id → product_jobs.id (nullable until started)
  sheet_row_number (nullable, filled when the row is claimed)
  error_message, started_at, finished_at

UNIQUE (batch_id, normalized_url)                  -- no dupes inside a batch
PARTIAL UNIQUE (tenant_id, normalized_url) WHERE status IN ('queued','running')
                                                   -- one live run per URL per tenant
```

`product_jobs` gets `tenant_id`, `batch_item_id` (nullable), and `pipeline_stage` (Section 5).

The partial unique index is the hard guarantee: even if two operators upload the same URL in two batches at the same second, the second insert fails and that row becomes `skipped: already_running`.

---

## 4. Dispatch to n8n — parallel, but controlled

You are right that n8n Cloud can run several executions of the same workflow in parallel. The limiting factors are **not** n8n; they are:

| Shared resource | Risk when 30 start at once |
|-----------------|----------------------------|
| **Google Sheets API** | 60 writes/min/user quota; `Read Master sheet rows` on every execution → 429s |
| **Sheet row claiming** | Two executions appending "next free row" → duplicate rows / wrong row picked |
| **ImgBB / Photoroom** | Rate limits, already seen failures on rapid repeats |
| **Shopify Admin API** | REST bucket 40 req/s-ish; variants cap 100 |
| **OpenAI** | Fine at this scale but cost spikes |

### 4.1 Dispatcher design (portal-side, no n8n queue changes)

```text
Batch status = running
Dispatcher tick (every ~5–10 s, or on each item finish):
  running_items < batch.concurrency_limit ?
    → pick next pending item (by position)
    → claim sheet row (Section 4.2) → create product_job → POST n8n webhook
    → item.status = running
Item completes (poll finalize / progress callback) → free a slot → next item
```

- Default `concurrency_limit = 3` (tunable per tenant; start at **1** for the first pilot batch, then 3).
- A batch of 30 at concurrency 3 with ~2–3 min per product ≈ 25–30 min total. That is acceptable and far safer than 30 at once.
- Dispatcher runs where? Options: (a) Render cron hitting `POST /api/batches/:id/tick`; (b) a small loop kicked by the poll endpoint when the batch page is open; (c) later, a real worker. **v1 = (a) + (b) together** — cron guarantees progress even if nobody has the page open; the page tick makes it feel instant.

### 4.2 Sheet row claiming (fixes "append next free row" races)

Today `prepareSheetRowForProductUrl` finds the URL's row or the next empty row and writes. With parallel starts that is racy. Plan:

1. Portal **pre-allocates** rows for the whole batch **in one write** when the batch starts: for each item write `Product URL` (+ `Batch run = RETRY`, + `Audience gender (manual)` if provided) to consecutive rows → store `sheet_row_number` on each item.
2. n8n webhook payload gets **`sheet_row`** in addition to `product_url` and `job_id`. The `Batch route rows` code prefers `sheet_row` when present, and falls back to URL match (existing behaviour for single Product runs).
3. Because rows are already claimed, n8n never needs to append; parallel executions touch **different** rows only.

### 4.3 n8n changes for batch (small, additive)

| Node | Change |
|------|--------|
| **Portal webhook intake** | Accept `sheet_row`, `tenant_id`, `batch_id`, `batch_item_id`; pass through as `_portal_*` |
| **Batch route rows** | If `_portal_sheet_row` present → select that row; else URL match |
| **Progress reporter** (new HTTP Request nodes, 4–6 places) | `POST {PORTAL_URL}/api/jobs/{job_id}/progress` with `{ stage, patch }` — see Section 5 |
| **Read Master sheet rows** | Optional: read only `A{row}:BF{row}` when `sheet_row` is known (reduces quota use a lot) |
| Schedule batch / GO | Unchanged; still available for the manual sheet workflow |

Everything else (scrape, inference, AI, QA, Shopify) is the **same pipeline**. Batch is a new intake + row selection, not a new workflow.

---

## 5. What the user sees — live per-URL progress

Answer to "real-time updated or full batch updated": **per-URL, live**, with a batch summary bar. Nobody wants to stare at a spinner for 30 minutes.

### 5.1 Batch page (`/batches/:id`) layout

```text
Batch "FashionNova womens 30" — running  ▮▮▮▮▮▮▮▯▯▯  12/30 complete · 2 failed · 1 review · 3 running
[Pause] [Cancel remaining] [Download results CSV]

#  URL (short)                        Stage        QA    Score  Shopify        Started  Duration
1  fashionnova.com/…/jeans-123        complete     PASS  94     ✓ draft        19:02    2m41s
2  fashionnova.com/…/dress-77         complete     PASS  91     ✓ draft        19:02    3m02s
3  everlane.com/…/oxford              shopify      —     —      …              19:05    1m10s   ● live
4  …                                  ai copy      —     —                     19:05    0m44s   ● live
5  …                                  review       —     58     needs audience 19:03    2m05s   [Set Men/Women]
6  …                                  failed       FAIL  —      scrape 403     19:03    0m20s   [Retry]
…  …                                  pending
```

Click a row → same detail as History `View` (all snapshot fields + Shopify preview). Completed items are **already** History snapshots, so the History/Analytics tabs work for batch runs for free.

### 5.2 Where the live data comes from (DB-first polling)

Today's single-run poll re-reads the Google Sheet every 3 s. For 30 rows that is not viable (quota + latency). Plan:

1. **n8n → portal progress callbacks** at stage boundaries:
   `queued → scraping → inference → image → ai_copy → qa → shopify → complete | failed | review`
   Payload: `{ job_id, stage, patch: { title?, qaStatus?, aiScore?, shopifyProductUrl?, scrapeStatus?, errorMessage? } }`, signed with the same `X-Portal-Secret`.
2. Portal stores `pipeline_stage` + `last_patch_json` on `product_jobs`; the batch page polls **one** endpoint `GET /api/batches/:id` every 3–5 s → Postgres only. **Zero sheet reads** while watching.
3. **Sheet stays the contract (O1):** n8n still writes the sheet as today; on `complete` the portal does the existing `finalizeJobFromSheetRow` (one sheet read per finished item) → History snapshot. If a callback is missed, a fallback poll of the sheet row every 60 s catches it.
4. Single Product tab runs get the same benefit later (faster, fewer 502/poll issues).

### 5.3 Pause / cancel / retry semantics

| Action | Effect |
|--------|--------|
| **Pause** | Dispatcher stops starting new items; running ones finish |
| **Cancel remaining** | Pending items → `skipped`; running ones finish (n8n has no safe mid-run kill) |
| **Retry item** | New job for that item; validator's `already_running` rule applies; sheet row reused with `RETRY` |
| **Review item** (`needs audience` etc.) | Inline picker → writes `Audience gender (manual)` → retry |

---

## 6. Multi-tenant Google Sheets — tenant / agency isolation

Problem statement: one Google Sheet per deployment works for one account. With two tenants, tenant A and tenant B could run the **same competitor URL**; today's "find row by URL" would make them share/overwrite one row, and each tenant would see the other's data. Also lookups, prompt library and Shopify credentials differ per tenant.

### 6.1 Tenant model

```text
tenants
  id, slug, name, plan, created_at
  google_sheet_id, google_sheet_tab (default Master_Sheetv1)
  google_service_account_json (encrypted) | or shared SA + sheet shared to it
  n8n_webhook_url, n8n_webhook_secret          -- per tenant or shared workflow with tenant_id
  shopify_store_domain, shopify_token (encrypted)
  default_audience, batch_concurrency_limit, batch_max_urls (default 30)

tenant_members
  tenant_id, qa_user_id, role (owner | operator | viewer)
```

Every existing table gets `tenant_id`: `product_jobs`, `run_sheet_snapshots`, `lookup_datasets`, `batches`, `batch_items`, feedback tables (optional). All queries filter by the session user's **active tenant**. History/Analytics become tenant-scoped automatically.

### 6.2 Sheet isolation — the recommended option

| Option | Isolation | Ops effort | Verdict |
|--------|-----------|------------|---------|
| **A. One spreadsheet per tenant** (same template) | Full — rows can never collide | Create sheet from a master template on tenant onboarding (Drive copy API) | **Recommended** |
| B. One spreadsheet, one **tab per tenant** | Good; quotas shared | Simpler credentials; tab name from `tenant.google_sheet_tab` | Acceptable for early agency phase |
| C. One tab, `Tenant ID` column | Weak; row lookup must be `(tenant_id, url)`; formulas and n8n reads get slow | Least setup | **Avoid** |

With A (or B), "two tenants run the same product URL" is a non-issue: the URL lives in two different sheets/tabs, two different rows, two different Shopify stores. The portal's unique rule (Section 3) is already `(tenant_id, normalized_url)`.

### 6.3 n8n in multi-tenant

Two workable shapes:

1. **One shared workflow, tenant-aware.** Webhook payload carries `tenant_id`; a small **Tenant config** step (Code or HTTP to `GET /api/tenants/:id/n8n-config`, secret-protected) returns sheet id, tab, Shopify credentials name, prompt defaults. Google Sheets nodes use expressions for `documentId` / `sheetName`; Shopify nodes use per-tenant credentials selected by expression **or** the portal proxies Shopify writes. Lowest duplication; needs care with credential selection in n8n Cloud.
2. **One workflow copy per tenant** (generated by `scripts/build-portal-workflow-v5.py` with tenant parameters). Simple mental model, zero cross-tenant risk, but N workflows to update on every fix.

Recommendation: start with **(2) for the first 1–2 agency tenants** (fastest, safest), move to **(1)** once the workflow stabilises and the progress-callback API exists.

### 6.4 Lookups, prompts, disclosures per tenant

Already DB-backed (`lookup_datasets`). Add `tenant_id` and a **"copy defaults from global"** on tenant creation. Prompt/Variant/Disclosure library tabs live inside each tenant's sheet copy (Option A) so n8n reads stay tenant-local.

---

## 7. Phased build order (one PR each, testable alone)

| Phase | Scope | Exit criteria |
|-------|-------|---------------|
| **B0 — Schema** | `batches`, `batch_items`, `tenant_id` columns (single default tenant seeded), `pipeline_stage` on jobs | Migration deploys on Render; nothing user-visible changes |
| **B1 — Template + validator** | Download CSV template; `POST /api/batches/validate` (30 cap, dedupe, bad URL, already-running); Batch tab UI shows report | Upload 37 URLs → rejected; 30 with 3 dupes → "27 will run" |
| **B2 — Progress callbacks** | `POST /api/jobs/:id/progress` + n8n HTTP nodes at stage boundaries; Product tab poll reads DB first, sheet fallback | Single run shows stages without sheet polling; fewer 3-s sheet reads |
| **B3 — Row pre-claim + dispatcher** | Pre-allocate sheet rows for a batch; `sheet_row` in webhook; `Batch route rows` honours it; tick endpoint + cron; concurrency 1 → 3 | 10-URL batch runs end-to-end with no row collisions |
| **B4 — Batch page** | `/batches`, `/batches/:id` live table, pause/cancel/retry, results CSV | Operator watches 30 URLs progress per row |
| **B5 — Gender inference hook** | Remove hard gender block for batch items; `review` state + inline picker (depends on scrape-first plan P1) | Ambiguous URLs no longer stop a batch |
| **B6 — Tenants** | `tenants`, `tenant_members`, active-tenant switch in header, per-tenant sheet id/tab, per-tenant lookups | Two tenants run the same URL without touching each other |
| **B7 — n8n tenant-aware** | Per-tenant workflow copies first, then shared tenant-aware workflow | New tenant onboarded without editing n8n by hand |

Suggested start: **B0 + B1 together** (pure portal, no n8n risk), then **B2** (also fixes today's polling pain), then B3.

---

## 8. Decisions (recommended defaults)

| # | Decision | Default | Rationale |
|---|----------|---------|-----------|
| 1 | Max URLs per upload | **30 hard cap — reject, never truncate** | Silent truncation hides user mistakes |
| 2 | Duplicates inside the upload | **Collapse to first occurrence, warn** | Rejecting the whole file for a paste slip is hostile |
| 3 | URL already `queued`/`running` for the tenant | **Skip that row, run the rest** | Batch keeps making progress; report shows the skipped row + reason |
| 4 | URL already finished (has Shopify URL / QA PASS) | **Skipped by default; explicit tick to re-run** | Re-runs cost OpenAI + Photoroom + ImgBB and can touch a live Shopify product |
| 5 | Concurrency | **1 for the pilot batch, then 3** | Check n8n Cloud plan concurrent-execution limit and ImgBB behaviour first |
| 6 | Sheet per tenant | **Do not build per-tenant sheet provisioning** — keep one sheet for the current tenant and migrate n8n to portal APIs before onboarding tenant #2 (Section 10). One spreadsheet per tenant is the temporary stopgap if a second tenant must start earlier. | Per-tenant sheet copies are throwaway work once the sheet stops being the system of record |

---

## 9. Out of scope for v1

- `.xlsx` parsing, drag-and-drop editors, scheduled/recurring batches.
- Mid-run kill of an n8n execution (we only stop dispatching).
- Cross-tenant analytics / agency roll-up dashboard.
- Replacing the Google Sheet as the human-facing contract (stays until O1 is deliberately retired — see Section 10 for the path).

---

## 10. Sheet → database: replacing the sheet as system of record

**Inventory (PortalShopiProAddV5.10.7):** 69 nodes; **11 Google Sheets nodes** (1 trigger, 8 `Update sheet …`, 3 reads: `Read Master sheet rows`, `Re-read sheet row`, `Re-read sheet after scrape`); Shopify is done with **6 plain HTTP Request nodes** (no Shopify credential node) — `Create a product API`, `Set Shopify variant stock`, `Upload image to Shopify`, `Get collection by handle`, `Add to Shopify collection`, `Shopify GraphQL enrich`.

### 10.1 Why the sheet must stop being the source of truth for multi-tenant

| Sheet as system of record | Cost in multi-tenant |
|---|---|
| One spreadsheet / tab per tenant | Provisioning via Drive copy, service-account sharing, per-tenant `documentId` in 11 nodes |
| Sheets API quota (60 writes/min/user, 300 reads/min/project) | Shared across all tenants' executions → 429s under any real load |
| "Next free row" / URL-match row selection | Races between parallel executions and tenants |
| Formulas pulling LookupTables / PromptLibrary / VariantLibrary / DisclosureLibrary | Unversioned logic duplicated per tenant sheet |
| Portal polls the sheet every 3 s | Latency + quota; already caused 502/poll bugs |

What the sheet provides today: (a) inputs to n8n, (b) outputs from n8n, (c) a grid humans can read and override. Postgres + portal already cover jobs, snapshots, lookups, History, Analytics. Gaps: libraries still on sheet tabs; no row-override editor.

### 10.2 Migration path (n8n keeps working at every step)

| Step | n8n change | Portal change |
|---|---|---|
| **S0 — Hybrid (now)** | none | DB owns jobs, batches, progress, history; sheet still written by n8n |
| **S1 — n8n reads from portal** | Replace the 3 read nodes with one HTTP Request → `GET /api/n8n/jobs/:id/context` (secret header) | Endpoint returns URL, audience, lookups, prompt text, variant preset, disclosures from Postgres. Move PromptLibrary / VariantLibrary / DisclosureLibrary CSVs into `lookup_datasets` (tenant-scoped) |
| **S2 — n8n writes to portal** | Replace the 8 `Update sheet …` nodes with `POST /api/n8n/jobs/:id/progress` / `.../result` (same payload shape as Section 5.2) | Store stage + field patches on `product_jobs`; finalize → History snapshot without a sheet read |
| **S3 — Sheet becomes export** | Delete Sheets nodes + Sheets trigger; keep Schedule/GO only if the manual-sheet mode is still wanted | Job / batch-item **Row editor** for overrides (Audience manual, Product category, Collection, Prompt ID, Variant preset); "Download CSV"; optional per-tenant "Export to Google Sheet" |

Why portal API rather than n8n → Postgres directly: one auth model (existing `X-Portal-Secret` / `PORTAL_WEBHOOK_SECRET`), Render DB not exposed to n8n Cloud IPs, schema changes without touching n8n, tenant scoping enforced server-side.

Sheet row pre-claim (Section 4.2) is only a **bridge** while Sheets nodes exist; after S1/S2 it is not needed.

### 10.3 Multiple Shopify stores per tenant — all from the portal

```text
shopify_stores
  id, tenant_id, shop_domain, api_version, location_id
  access_token_enc (AES-GCM, key = PORTAL_ENCRYPTION_KEY env), token_last4
  default_product_status (draft | active), label, is_default
  connected_at, last_verified_at, verify_error
```

- **Connect tab (per tenant):** owner pastes `shop_domain` + Admin API access token from a Shopify **custom app** (scopes `write_products`, `write_inventory`, `read_locations`, `write_publications`). Portal verifies with `GET /admin/api/{ver}/shop.json`, stores the token encrypted, shows shop name + last4. Later: Shopify OAuth for one-click connect.
- **Batch / run picks a target store** (`batch.shopify_store_id`, default store per tenant).
- **n8n never sees tokens — portal proxy:** the 6 Shopify HTTP Request nodes change only their base URL to `{PORTAL_URL}/api/n8n/jobs/{job_id}/shopify/<admin path>` with the portal secret. The proxy resolves job → tenant → store, forwards to `https://{shop_domain}/admin/api/{ver}/<path>` with the decrypted token, returns the Shopify response unchanged (REST and GraphQL). Tokens stay in Postgres; nothing tenant-specific in the workflow; no per-tenant workflow copies needed.
- **n8n credential switching is not required** because Shopify is HTTP, not the Shopify node. Same trick applies to ImgBB/Photoroom keys if they ever become per-tenant.

### 10.4 Revised build order

B0 schema → B1 template + validator → **B2 progress callbacks (= S2 start)** → B3 dispatcher (with sheet pre-claim as bridge) → B4 batch page → **S1 context endpoint + Shopify proxy** → B6 tenants + `shopify_stores` + Connect tab → **S3 remove Sheets nodes** → B7 becomes unnecessary (single tenant-aware workflow by construction).
