# Audience: URL rules, page peek, and unisex

## Where the code lives

| Concern | File |
|---------|------|
| URL path / handle → men \| women \| kids | `apps/portal/lib/audience-gender.ts` → **`detectGenderFromUrl()`** |
| URL + page text → confidence + evidence | same file → **`inferAudience()`** |
| Unisex wording (cap confidence, no auto-run) | same file → **`UNISEX`** regex inside **`inferAudience()`** |
| Fetch page (JSON + HTML) | `apps/portal/lib/scrape.ts` |
| Orchestrate peek + lookups | `apps/portal/lib/product-peek.ts` → **`peekProductUrl()`** |
| Product Run / Check lookups | `apps/portal/app/api/jobs/start/route.ts`, `app/api/lookups/preview/route.ts` |
| Batch Check URLs | `apps/portal/lib/batch-preflight.ts` + `batch-validate.ts` |

## URL matching (why LA Apparel failed before)

Old rules only matched **`/women/`** or **`womens-`**. Collection paths like **`/collections/women-dresses/`** use **`women-`** (no “s”, no trailing slash after `women`).

Current rules (pathname + handle) also match:

- **`/women-`**, **`/women/`**, **`/womens-`**, **`/womens/`**
- Same idea for **men**, **kids**, **boys**, **girls**, **children**
- **`womens-`** / **`mens-`** in product handles (e.g. Tecovas)
- Everlane short slugs: **`/products/f-…`** → women, **`/products/m-…`** → men (e.g. `f-otwr-…`, `m-swtr-…`)

**Women is checked before men** so paths like `/women-…` never hit men patterns.

If URL detection returns a gender, **`resolveLookupGender(url, 'auto')`** can run **without** waiting for a page peek (peek may still run for title/lookups).

## What the portal peek scrapes (not title-only)

One HTTP pass per URL (~8 s budget), **fail-soft**:

1. **Shopify `…/products/<handle>.json`** (if URL is a product page)  
   - **title**, **body_html** → description (HTML stripped)  
   - **vendor**, **product_type**, **tags**, **sku**, first variant **price**  
   - **option** names/values → sizes / colors (not full variant matrix)

2. **Else HTML fetch**  
   - Embedded Shopify product JSON in `<script type="application/json">`  
   - **JSON-LD** Product (title, description, category, etc.)  
   - **OpenGraph** (title, description, image)  
   - **`<title>`**  
   - **BreadcrumbList** names (when present)

**Not** scraped in peek: full DOM, browser render, every image, every variant row, or n8n-depth extraction.

**Audience inference** uses: URL + **title** + **product_type** + **tags** + **breadcrumbs** + first **~1200 chars** of description (description weighted lower than title).

**Lookups** (Type, Collection, prompt, taxonomy) use URL + peek **title** + description/product_type; taxonomy index uses **URL + title only** (long descriptions were skewing leaves).

**Sheet on Run:** peeked **title/description** can fill **Source Title / Source Description** when the user did not type hints (typed hints always win).

## Unisex URLs (e.g. LA Apparel `/collections/unisex-t-shirts/…`)

**Function:** `detectUnisexFromUrl()` in `audience-gender.ts` (path contains `/unisex-` or `/unisex/`).

- **Auto never picks** men or women from the page when the URL is unisex — even if Shopify **tags** list both `Men` and `Women` (common on blank tees).
- **Batch:** row → **Pick audience** with reason `unisex URL — pick Men or Women`.
- **Product:** yellow **Unisex URL — pick Men or Women**; Run / Check lookups return **400** until you choose.
- After you pick **Men** or **Women**, peek runs **lookups** with that audience (Type, Collection, prompt).

There is still no fourth sheet audience **`unisex`** — you choose which gendered pipeline to run.

## Unisex wording on the page (title/tags)

- Portal audience is still **`men` | `women` | `kids`** only (sheet **Target audience**, lookup CSV gender columns, n8n pipeline).
- If **unisex / gender-neutral / for everyone** appears in title, tags, or description, **`inferAudience()`**:
  - sets **`unisex = true`**
  - **caps confidence at 60** (below **`AUDIENCE_CONFIDENT_THRESHOLD` = 70**)
  - → **Auto will not run**; user must pick Men, Women, or Kids (Batch: **Pick audience** row).
- There is **no** lookup row type **`unisex`** yet. To “configure” unisex properly later you would typically:
  - add **`unisex`** (or neutral) to audience enums + sheet column + lookup maps, **or**
  - keep forcing a manual pick and map in lookup CSV by **product_type** keyword `unisex`, **or**
  - default unisex SKUs to one gender’s variant preset with neutral copy (business choice).

We are **not** building full unisex product logic in B1.5 — only **detect + don’t auto-guess** so unisex items are not forced into women/men by mistake.

## Decision flow (Product tab, Auto)

```
URL → detectGenderFromUrl?
  yes → use for Run (peek optional for title/lookups)
  no  → peekProductUrl → inferAudience
         confidence ≥ 70 → Run with guessed gender
         else            → 400 / Pick audience (show best guess if any)
Manual Men/Women/Kids → always wins
```
