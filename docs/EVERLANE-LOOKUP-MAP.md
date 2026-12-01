# Everlane → portal lookups (cheat sheet)

**Algorithm, limits, and day log:** [EVERLANE.md](./EVERLANE.md)

Maps [everlane.com](https://www.everlane.com/) nav to **sheet / portal** fields. Keyword rules live in `lookup/lookup-product-type-map.csv` and `lookup/shopify-taxonomy-gids.json`.

## Rules

- **Disclosure preset ID** should match **Variant preset ID** and your **Collection** (same family as the QA prompt). Preview anchors disclosures to `Variant preset ID` / collection, not global keyword priority alone — so blazers in `womens-outerwear` stay `uk-outerwear`, not `uk-shirts` when “shirt” appears in scrape text.
- **Audience:** `womens-…` / `mens-…` in product slug; short slugs `…/products/f-…` (women) and `…/products/m-…` (men) — portal **Auto** picks these from the URL.
- **Taxonomy:** curated **keyword** GID wins over `taxonomy-apparel-leaves.json` index score in preview.
- **QA:** `Source Title` + `Source Description` (competitor text) vs AI listing; specialist prompts in `sheet-prompt-library.csv`.
- **Collections:** sheet uses **your** Shopify handles (`mens-shirts`, `womens-outerwear`), not Everlane collection URLs.

## Men (Everlane collection → your stack)

| Everlane | Your collection | Prompt ID |
|----------|-----------------|-----------|
| Tees | `mens-tees` | `mens-tee-qa90` · variant `uk-tees` |
| Shirts (corduroy, poplin, oxford) | `mens-shirts` | `mens-shirt-qa90` · variant `uk-shirts` |
| Linen shirts (`linen-ss`, linen in slug) | `mens-shirts` | `mens-shirt-qa90` (not `mango-linen-qa90`) |
| Thermal / waffle knit crews | `mens-sweaters` | `mens-sweater-qa90` |
| Sweaters / hoodies / fleece | `mens-sweaters` | `mens-sweater-qa90` · variant `uk-sweaters` |
| Denim / easy pant | `mens-pants` | `mens-jeans-qa90` / `mens-pants-qa90` |
| Joggers / m-btm casual | `mens-bottoms` | `mens-bottoms-qa90` |
| Jackets / coats / m-otwr | `mens-outerwear` | `mens-outerwear-qa90` · variant `uk-outerwear` |
| Shorts | `mens-pants` | `mens-shorts-qa90` |

## Women

| Everlane | Your collection | Prompt ID |
|----------|-----------------|-----------|
| Tees | `womens-tees` | `womens-tee-qa90` · `uk-tees` |
| Henley (`hnly`, `rag-hen`, title henley) | `womens-tops` | `womens-top-qa90` (not plain tee) |
| Woven shirts (linen, poplin, `f-btdn-fla-*` flannel) | `womens-shirts` | `womens-shirt-qa90` · `uk-shirts` + flannel COPY_FAIL facts |
| Knit tops / henley / caftan | `womens-tops` | `womens-top-qa90` · `uk-shirts` |
| Sweaters / cardigans | `womens-sweaters` | `womens-sweater-qa90` · `uk-sweaters` |
| Denim / Pants / Shorts & Skirts | `womens-bottoms` | `womens-jeans-qa90` / `womens-trouser-qa90` / `womens-skirt-qa90` |
| Outerwear / Blazer / Field jacket | `womens-outerwear` | `womens-outerwear-qa90` |
| Fleece & lounge (`active-lounge`) | `womens-outerwear` | `womens-outerwear-qa90` |
| Dresses | `womens-dresses` | `womens-dress-qa90` |
| Intimates | `womens-intimates` | `womens-top-qa90` or generic |

## Taxonomy keywords (examples)

| Keyword | Short ID | Leaf |
|---------|----------|------|
| blazer | aa-1-10-2-18 | Blazers |
| field-jacket | aa-1-10-2-13 | Trench Coats (configured) |
| sweater / swtr | aa-1-13-12 | Sweaters |

### Everlane short slug tokens (sweaters)

| Token | Meaning | QA hint |
|-------|---------|---------|
| `hnly` / `rag-hen` | Henley knit top | `womens-top-qa90` — placket/henley, not crew tee |
| `cdgn` / `apc` | Cardigan / alpaca | Say cardigan + alpaca from source — not cashmere crew |
| `hzip` | Half-zip sweater | Half-zip / merino — not full-zip or cashmere unless source says so |
| `ecm` | Cashmere | Keep “cashmere” in copy — do not genericize to “knit” only |
| `cr` | Crew neck pullover | No “cardigan” unless `fzip` or source says cardigan |
| `fzip` | Full zip | Cardigan / zip-front language OK |
| `ls` | Long sleeve | Match sleeve length in title and alt |
| `obstrip` | Stripe pattern | Mention stripe when factual |
| `puff` / `puff-sht` | Puffer (short when `sht`) | Puffer/down copy — not blazer linen tags; taxonomy `puffer` GID |
| sweatshirt | aa-1-13-14 | Sweatshirts |
| jacket (generic) | aa-1-10-2-11 | Sport Jackets |

## Other retailers

Keep **vendor row** (`everlane.com` → Everlane) site-specific. Reuse the same **prompt IDs**, **collection handles**, and **keyword → GID** pattern when URL + title + description are clear.

After CSV edits: `python3 scripts/sync-taxonomy-gids-to-org.py`, sync portal data, redeploy portal, re-import n8n `PortalShopiProAddV5.10.7.json`.