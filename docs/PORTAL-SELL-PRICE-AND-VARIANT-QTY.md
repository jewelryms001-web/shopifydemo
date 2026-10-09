# Portal sell price and per-variant quantity

## Shipped: one qty and one price for the whole product

The Product tab has **Sell price** and **Qty each variant** (default **5**). Run writes them on the sheet before n8n starts. Image generation is a later step and is not changed by these fields.

| Field | Sheet column | Shopify |
|---|---|---|
| Qty each variant | `Inventory quantity` | That stock on **every** scraped variant. Not split. `5` and 6 sizes → six variants at 5. `0` is allowed. |
| Sell price | `Price` | That price on every variant. Blank leaves `Price` empty, and n8n still uses **Competitor price**. |
| Batch | `Inventory quantity` = 5 | Same per-variant stock. No sell-price box on the batch tab yet. |

All scraped variants are created, up to Shopify’s 100-variant cap. Competitor stock on a size is ignored.

Re-import `PortalShopiProAddV5.10.7.json` so n8n stops dividing the sheet quantity by the variant count, and so stock is written with `inventory_levels/set`. The location id comes from the variant’s inventory level (`read_inventory`). The workflow does not call `/locations.json`, which returns 403 without the `read_locations` scope.

## Still later: a qty box per size

The grid below is not built. One number on the Product tab covers every variant.

Competitor price stays a reference. The store price and the stock on each variant come from the portal.

## Why

Today the sheet has one `Price` cell and one `Inventory quantity` cell for the whole product.

| Input | One variant | Many variants (size × color) |
|---|---|---|
| `Price` empty | Shopify price is missing. This workflow does not copy `Competitor price` into the draft. | Same. Every variant is `0.00` or empty. |
| `Inventory quantity` = 60 | That variant gets 60. | The variant builder splits 60 evenly (`floor(total ÷ variant count)`). You cannot set XS Black = 2 and M Black = 20. |

Scraped variant JSON from the competitor sometimes has a competitor price per size. It does not have your stock. Those prices are not your sell price.

## What we will build

**One sell price per product.** Typed on the portal. Every variant on that draft uses it.

**One quantity per variant.** After Check URLs or the Product-tab peek, the portal knows the matrix (Black / XS, Warm Beige / S, …). Each cell is a qty box. Empty means 0.

**Competitor price is never the Shopify price.** `Competitor price`, competitor currency, and prices inside `Scraped variants` stay on the sheet for reference only.

Per-variant **prices** (different money for XS vs XL) are out of scope. One portal price for every variant. A price column can be added on the same grid later.

## Sheet

Written by the portal on Run (Product or Batch), before n8n starts:

| Column | Contents |
|---|---|
| `Price` | Sell price, e.g. `49.00`. Store currency. No conversion from the competitor. |
| `Variant quantities` | JSON list. One object per variant you filled: `option1`, `option2`, `option3`, `qty`. Match values, not competitor SKUs. |
| `Inventory quantity` | Sum of the qty boxes. Keeps the single-variant path and gives the sheet a total. |

Example:

```json
[
  {"option1": "Black", "option2": "XS", "qty": 2},
  {"option1": "Black", "option2": "M", "qty": 20}
]
```

## n8n

Change is only in the variant builder (`scripts/n8n-shopify-variants.js`, then re-sync into the workflow).

- Sell price = sheet `Price` only. If it is empty, stop that product with “sell price missing”. Do not read `Competitor price`.
- Each Shopify variant qty = the matching row in `Variant quantities`.
- If that list is missing and there is exactly one variant, use `Inventory quantity` (today’s behaviour).
- If that list is missing and there are many variants, do not split the total. Leave those quantities at 0 and say so on the sheet.
- Stock is still applied with `inventory_updates` by SKU after create. Shopify’s create call does not reliably set `inventory_quantity`.

Shopify REST still caps a product at 100 variants. The grid only lists variants that will actually be created.

## Portal UI

**Product tab.** Sell price, then the qty grid under the audience picker once the peek or the lookup size/color preset is known. Run waits until price is filled. All zeros is allowed (draft with no stock).

**Batch.** Same grid on each URL after Check URLs. Run batch writes `Price` and `Variant quantities` on that sheet row. The live batch panel can show price, variant count, and total stock.

**When the matrix is not known yet.** Build the grid from the lookup preset already on the sheet (Option 1 values × Option 2 values), the same lists n8n uses. If that is also empty, show one qty box.

## Build order

1. Product tab: price field + qty grid, write the two sheet columns, n8n reads them and refuses competitor price.
2. Batch: same grid per row, written at Run batch.
3. Live batch panel: show price and stock totals while the row runs.
