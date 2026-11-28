# Everlane lookup program (living log)

Minimal tracker for **metadata accuracy** on Everlane (and similar) URLs. Cheat sheet: [EVERLANE-LOOKUP-MAP.md](./EVERLANE-LOOKUP-MAP.md).

---

## Definitions

| Term | Meaning |
|------|--------|
| **Lookup pack** | Portal output: vendor, category, collection, variants, prompt, taxonomy GID, disclosures. |
| **Rule search text** | `URL + title + description` — drives product-type, collection, disclosure keyword rules. |
| **Taxonomy search text** | `URL + title` only — fuzzy index + keyword GID (description ignored on purpose). |
| **Page peek** | One HTTP read before n8n: Shopify `.json` or HTML; feeds title/description hints. |
| **Priority** | In CSV maps, **lower number wins** (e.g. `4` beats `10`). |
| **Anchor** | Disclosure (and variant) preset aligned to **collection + variant preset**, not a stray keyword in copy. |

---

## Algorithm we accept today (v1)

1. **Audience** — URL slug (`womens-`, `mens-`, `m-`) → manual override → page title/tags.
2. **Product type** — Best row from `lookup-product-type-map.csv` for gender + rule search text; URL hints (e.g. trucker).
3. **Collection** — Collection map **or** type row handle; **override** if category is outerwear but map said tops/shirts.
4. **Taxonomy** — Keyword from type row + URL/category hints → GID; index only if keyword misses.
5. **Prompt** — From resolved **product category** + URL (`resolvePromptId`).
6. **Variant preset** — Profile + category (blazer/sweatshirt ≠ shirt).
7. **Disclosure** — Anchor to variant/collection preset; keywords **inside** that preset; block shirt/pant steals on outerwear copy.

**Not solved yet:** competing keywords in one slug (`swtr` + `jkt`), breadcrumb words at end of description (`Sweaters`), marketing language without garment nouns, color/material synonyms, occasion copy without category words.

---

## How matching picks a row (short)

| Source | Used for |
|--------|-----------|
| **URL + title + description** | Product type, collection, disclosure keywords (`match_where`: url / title / any) |
| **URL + title only** | Shopify taxonomy fuzzy index (description ignored on purpose) |
| **Winner** | Lowest **priority** number wins; longer keyword ties; then **code overrides** (jkt before swtr, outerwear collection fix) |

Gender: manual pick → URL slug → page title/description (audience). Variants: **category + variant profile**, not a separate gender map.

`taxonomy-apparel-leaves.json` is **not** in KMS — it is a fallback index inside the portal when no keyword GID matches. KMS **Taxonomy keywords** is the same data as `shopify-taxonomy-gids.json` (47 keywords), not 47 collections.

Peek description is **max 600 chars** for rules; the preview shows **all chars used** in a scroll box.

## Inputs & limits

| Input | Used for | Limit |
|-------|----------|--------|
| Title | Rules + taxonomy + audience | Full (if peek/paste) |
| Description | Rules + disclosures + audience | Peek **600 chars** (`PEEK_DESCRIPTION_MAX_CHARS`); audience slice **1200** |
| UI preview | Display only | Was **200** chars — now expandable full text in portal |
| Vision (later) | Category when text fails | Portal image vision → fabric/silhouette hints |

Descriptions on PDPs are **not copies of category names** — they sell use-case and fit. Rules must lean on **URL + title + slug tokens** (`jkt`, `blazer`, `field-jacket`) more than long prose.

---

## Failure patterns to watch (Everlane)

| Pattern | Example | Mitigation |
|---------|---------|------------|
| Abbrev slug clash | `f-swtr-boi-jkt-*` | `jkt` rules priority 4; taxonomy jacket before sweater |
| Scrape breadcrumb | Description ends with `Sweaters` | Prefer URL/title; future: strip trailing nav crumbs |
| Styling copy | “over pants or skirts” | No trouser disclosure on outerwear category |
| No gender in URL | Neutral slug | Manual audience on Product tab |
| Weak title | Brand-only title | Paste title or rely on slug keywords |
| og:description only | Short peek | Paste snippet or raise peek tier / use `.json` when available |

---

## Day log

| Date (UTC) | Accepted change |
|------------|-----------------|
| 2026-11-28 | Field jacket → trench GID; `uk-outerwear` disclosures for blazer. |
| 2026-11-28 | Women's blazer `Women >` vs `men >` prompt bug fixed. |
| 2026-11-28 | Sweater/sweatpant/`active-lounge` rows; taxonomy `aa-1-13-12`. |
| 2026-11-28 | Disclosure preset anchored to variant + collection (#198). |
| 2026-11-28 | Everlane `jkt` slug; outerwear collection override; merino jacket fixture (#199). |
| 2026-11-28 | Doc split: MAP = nav table; **this file** = algorithm + log. Portal preview shows full rule text + conflicts. |

---

## Roadmap (accuracy first)

1. **See what rules saw** — Full rule search text + taxonomy text + matched rows in Product/Lookups preview (UI).
2. **Regression URL list** — One row per failure in `scripts/test-audience-gender.ts` / Everlane fixtures.
3. **CSV hygiene** — Vendor slug tokens (`jkt`, `m-swtr`, `field-jacket`); avoid broad `sweater` beating `jacket` when both hit.
4. **Peek quality** — Prefer Shopify JSON body; optional higher description cap with “noise” filter.
5. **Phase 2 — Vision** — When text stays ambiguous, optional image pass: garment type, color, sleeve length (portal → lookup hints).

---

## Files you edit

| File | Role |
|------|------|
| `lookup/lookup-product-type-map.csv` | Category + default collection + taxonomy keyword |
| `lookup/lookup-collection-map.csv` | Collection handle |
| `lookup/shopify-taxonomy-gids.json` | Keyword → GID |
| `apps/portal/lib/lookup-enrich.ts` | Overrides and anchor logic |
| `sheet-disclosure-library.csv` | Care text presets |
| `scripts/test-audience-gender.ts` | Everlane regression URLs |

Postgres **Lookups** tab overrides CSV until reseed; after git merge, deploy + `seed-portal-lookups.ts` if needed.