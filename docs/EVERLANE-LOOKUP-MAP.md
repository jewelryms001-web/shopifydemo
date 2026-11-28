# Everlane → portal lookups (cheat sheet)

**Algorithm, limits, and day log:** [EVERLANE.md](./EVERLANE.md)

Maps [everlane.com](https://www.everlane.com/) nav to **sheet / portal** fields. Keyword rules live in `lookup/lookup-product-type-map.csv` and `lookup/shopify-taxonomy-gids.json`.

## Rules

- **Disclosure preset ID** should match **Variant preset ID** and your **Collection** (same family as the QA prompt). Preview anchors disclosures to `Variant preset ID` / collection, not global keyword priority alone — so blazers in `womens-outerwear` stay `uk-outerwear`, not `uk-shirts` when “shirt” appears in scrape text.
- **Audience:** `womens-…` / `mens-…` in product slug; men also `…/products/m-…`.
- **Taxonomy:** curated **keyword** GID wins over `taxonomy-apparel-leaves.json` index score in preview.
- **QA:** `Source Title` + `Source Description` (competitor text) vs AI listing; specialist prompts in `sheet-prompt-library.csv`.
- **Collections:** sheet uses **your** Shopify handles (`mens-shirts`, `womens-outerwear`), not Everlane collection URLs.

## Men (Everlane collection → your stack)

| Everlane | Your collection | Prompt ID |
|----------|-----------------|-----------|
| Tees / Shirts | `mens-shirts` | `mens-tee-qa90` / `mens-shirt-qa90` |
| Sweaters | `mens-outerwear` | `mens-knit-qa90` |
| Denim | `mens-pants` | `mens-jeans-qa90` |
| Pants / Chinos / Sweatpants | `mens-pants` | `mens-pants-qa90` |
| Outerwear / Hoodies | `mens-outerwear` | `mens-knit-qa90` or `generic-fashion-qa90` |
| Shorts | `mens-pants` | `mens-shorts-qa90` |

## Women

| Everlane | Your collection | Prompt ID |
|----------|-----------------|-----------|
| Tops / Tees / Sweaters | `womens-tops` | `womens-top-qa90` |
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
| sweatshirt | aa-1-13-14 | Sweatshirts |
| jacket (generic) | aa-1-10-2-11 | Sport Jackets |

## Other retailers

Keep **vendor row** (`everlane.com` → Everlane) site-specific. Reuse the same **prompt IDs**, **collection handles**, and **keyword → GID** pattern when URL + title + description are clear.

After CSV edits: `python3 scripts/sync-taxonomy-gids-to-org.py`, sync portal data, redeploy portal, re-import n8n `PortalShopiProAddV5.10.7.json`.