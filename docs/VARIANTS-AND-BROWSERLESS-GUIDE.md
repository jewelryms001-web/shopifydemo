# VariantLibrary + Browserless guide

## Separate VariantLibrary sheet (not mixed with LookupTables)

Variants are configured on their own tab — **VariantLibrary** — like PromptLibrary.

| Tab | Purpose |
|-----|---------|
| **LookupTables** | Vendor, category, collection only |
| **VariantLibrary** | Size/color/option presets — any combo Shopify accepts |
| **PromptLibrary** | AI listing prompts |
| **Master_Sheetv1** | Product URLs + optional overrides |

Import `sheet-variant-library.csv` into a tab named **VariantLibrary**.

## How presets work

Each row in **VariantLibrary** is one preset:

| Column | Example |
|--------|---------|
| preset_id | `uk-shirts` |
| match_profile | `clothing_alpha` (auto-pick when preset blank) |
| option1_name | `Size` |
| option1_values | `XS,S,M,L,XL,XXL` |
| option2_name | `Color` |
| option2_values | `Black,Navy,White,Grey,Beige,Red,Olive,Tan,Blue,Burgundy` |
| option3_name | (optional) `Length` |
| option3_values | (optional) `30,32,34` |

The workflow builds **every combination** (cartesian product) — same as Shopify variant matrix.

### Built-in presets (edit freely)

| preset_id | Options | Notes |
|-----------|---------|-------|
| `uk-shirts` | Size + Color | UK alpha, 10 sell colors |
| `us-shirts` | Size + Color | US sizes incl. 2XL |
| `uk-jeans` | Waist + Length + Color | UK jeans grid |
| `us-jeans` | Waist + Length + Color | US waist range |
| `uk-shoes` | UK Size + Color | 10 colors |
| `us-shoes` | US Size + Color | 10 colors |
| `bags` | Color only | 10 colors, one size |
| `generic` | Size + Color | Fallback |
| `custom` | (empty) | You type options on the product row |

## What you type on the product sheet

| Column | You type? |
|--------|-----------|
| **Product URL** | Yes |
| **Variant preset ID** | Optional — e.g. `us-shirts`, `uk-jeans`. Leave blank = auto from profile |
| **Option 1/2/3 name + values** | Formulas — edit **VariantLibrary** instead |
| **Colors** | **Sell colors** picker — comma-separated (e.g. `Black,Navy`). Empty = all preset colors. Set data validation from **ColorPalette** tab. Scrape can pre-fill. |
| **Sizes / Lengths** | Display mirrors; scrape can fill Sizes |

### Custom combo (any Shopify options)

1. Set **Variant preset ID** = `custom`
2. Delete formulas in **Option 1 name**, **Option 1 values**, etc.
3. Type any names Shopify accepts, e.g. `Material` + `Cotton,Linen` or `US Size` + `8,9,10`

Or add a new row to **VariantLibrary** with your preset_id and import again.

## Priority when building variants

1. **Scraped variants** JSON (from competitor page)
2. **Option 1/2/3** columns (from VariantLibrary formulas)
3. Manual **Sizes / Colors / Lengths** on the row
4. Single-variant fallback

## Browserless (one-time n8n setup)

| Credential | Value |
|------------|-------|
| Type | HTTP Query Auth |
| Name | `Browserless API` |
| Query param | `token` = your browserless.io API key |

**Auto-routing (Browserless):** Mango, Macy's, Zara, Gap, Lululemon, Calvin Klein, Tommy Hilfiger, Abercrombie, Ralph Lauren, etc. — see `BROWSER_DOMAINS` in `scripts/n8n-scrape-extractors.js`.

**Shopify .json fast path:** Everlane, Skims, MATE, Tecovas, Fashion Nova, Dôen, Origin, LA Apparel, Black Halo, Universal Standard — see `SHOPIFY_JSON_DOMAINS` in the same file.

**Force browser** = `YES` on any row forces Browserless.

**Endpoint:** `https://production-sfo.browserless.io/unblock` (not `/content` — Lululemon/Mango return 500 on `/content`). n8n credential: HTTP Query Auth, param name `token`.

## Scrape → lookup → variant fallback order

1. **Website scrape** (HTTP, Browserless, or Shopify `.json`) fills Title, image, Sizes, Colors (sell picker), Scraped variants JSON.
2. **Update sheet scraped** writes scrape columns only (never formula columns like Vendor/Options).
3. **Re-read sheet after scrape** — LookupTables formulas set Vendor, category, Variant profile, Collection; VariantLibrary formulas set Option 1/2/3.
4. **Build Shopify product** — scraped variants win; else Option columns (filtered by **Colors** sell picker); else single variant.

## Sell colors dropdown (Google Sheets)

1. Import `sheet-color-palette.csv` → tab **ColorPalette**
2. On **Master_Sheetv1**, select **Colors** column → Data validation → Dropdown from range `ColorPalette!A2:A`
3. Allow **Show dropdown in cell**; users can still type custom colors (comma-separated) e.g. `Black,Navy,Coral`
4. Leave **Colors** empty to use all preset colors from VariantLibrary

**Per-color product images** are not automated yet — one **Product image URL** per row today. Multi-image per color is a future phase.

## DisclosureLibrary (Shopify metafield)

Import `sheet-disclosure-library.csv` → tab **DisclosureLibrary**. This CSV is the **lookup table** (preset_id, match_profile, keyword, priority, disclosure_text) — it does not change per product. Product rows auto-fill from it via formulas on **Master_Sheetv1**.

**Shopify:** create product metafield `custom.disclosures` (Multi-line text). The pinned `shopify.disclosure` (List of Disclosure) is a different field — see [SHOPIFY-METAFIELDS-SETUP.md](./SHOPIFY-METAFIELDS-SETUP.md).

Example row: `uk-shirts` + `clothing_alpha` + keyword `shirt` → when a product URL/title contains “shirt”, column **Disclosure preset ID** shows `uk-shirts` and **Disclosures** pulls the care text from column E.

| Column on product sheet | Behaviour |
|-------------------------|-----------|
| **Disclosure preset ID** | Formula — auto shows e.g. `uk-shirts`, `uk-jeans`, `uk-shoes` (type to override) |
| **Disclosures** | Formula — pulls text from **DisclosureLibrary** using preset id in AH |
| **Shopify Category** | Leave blank — workflow sets taxonomy via GraphQL from **Product category**. Optional GID override only. |

**Collection** (column M) is separate — it maps to your Shopify collection handle and already works. You do not need **Shopify Category** filled on the sheet.

Import **DisclosureLibrary** tab first — without it formulas show blank (not `#ERROR!`).

Edit disclosure text in **DisclosureLibrary** — not on every product row. To override one product, type in **Disclosures** or **Disclosure preset ID**.

## Re-import checklist

1. `sheet-disclosure-library.csv` → **DisclosureLibrary** tab
2. `sheet-variant-library.csv` → **VariantLibrary** tab
3. `sheet-color-palette.csv` → **ColorPalette** tab (dropdown source)
4. `sheet-lookup-tables.csv` → **LookupTables**
5. `sheet-products.csv` → **Master_Sheetv1** (gid `736825037`)
6. `ShopifyProductAdd.V2.json` → n8n
