# Shopify metafields & category setup (BEACON BEE)

Your sheet row can show **PASS 90** and **LIVE_DRAFT** while Shopify still has an empty **Category** and **Disclosures** — usually because of a **metafield definition mismatch** or a **silent GraphQL error**.

## What the workflow writes

After REST product create, the workflow runs a GraphQL step (`Shopify GraphQL enrich`) that sets:

| Target | API | Sheet source |
|--------|-----|--------------|
| **Shopify taxonomy category** | `productSet` → `category` | **Product category** (keyword match) or **Shopify Category** (full GID) |
| **Care / fit disclosures** | `metafieldsSet` | **Disclosures** column (from DisclosureLibrary formulas) |

### Category mapping (auto)

`Men > Shirts > Linen` contains `shirt` → maps to:

`gid://shopify/TaxonomyCategory/aa-1-13-8` (Shirts)

Override per row by pasting a full GID in **Shopify Category** (column AI).

### Disclosures mapping

The workflow writes to:

- **Namespace:** `custom`
- **Key:** `disclosures`
- **Type:** Multi-line text

**Not** `shopify.disclosure`.

---

## Why your admin looks “empty”

### 1. Disclosures — wrong metafield definition

Your store has **Disclosures** defined as:

- `shopify.disclosure`
- Type: **List of Disclosure** (metaobject references)

The workflow writes **plain text** to `custom.disclosures`. That is a **different field**. The pinned `shopify.disclosure` definition will stay at **“Used in: 0 products”** until you either link metaobject entries manually or change the workflow.

**Fix (recommended — 2 minutes):**

1. Shopify Admin → **Settings** → **Custom data** → **Products** → **Add definition**
2. Name: `Disclosures (workflow)`
3. Namespace and key: `custom.disclosures` (namespace `custom`, key `disclosures`)
4. Type: **Multi-line text**
5. Save

Keep `shopify.disclosure` if you need Shopify’s regulatory metaobject format later; the automation uses `custom.disclosures`.

### 2. Category — where to look in admin

The workflow sets **Standard product taxonomy** (GraphQL `product.category`), **not**:

- Legacy **Product type**
- Your sheet column **Product category** (`Men > Shirts > Linen` — merchandising path only)

In the product editor, open **Category** (taxonomy picker). After a successful enrich you should see something like **Shirts** under Apparel.

If it is still blank, check the n8n execution for **Shopify GraphQL enrich** and **Parse GraphQL enrich result** (`graphql_errors`). Common causes:

- Missing `write_products` scope on the Shopify app/credential
- HTTP GraphQL node credential not connected (separate from the REST “Create a product” node)
- Invalid taxonomy GID

### 3. Category metafields (Fabric, Color, Neckline, …)

Your screenshots show **metaobject definitions** added by Shopify (Fabric, Target gender, Color, etc.). These are **category-assigned attributes** that appear **after** you set the taxonomy category. The workflow does **not** fill them yet — only the taxonomy category and `custom.disclosures`.

---

## Fix an existing product (e.g. mango linen shirt)

1. Add `custom.disclosures` definition (above).
2. In n8n, open the last run → **Parse GraphQL enrich result** → note `graphql_errors`.
3. Re-run enrichment for that product:
   - **Option A:** In Shopify admin, set **Category** manually and paste **Disclosures** text into `custom.disclosures`.
   - **Option B:** Clear **Shopify Product URL** and **Status** on the sheet row, set **QA Status** to `FAIL`, re-trigger the workflow (creates a new draft — only if you want a fresh product).

After importing the latest workflow, failed GraphQL enrich is appended to **QA Issues** on **LIVE_DRAFT** rows.

---

## Checklist

| Step | Action |
|------|--------|
| 1 | Create product metafield `custom.disclosures` (Multi-line text) |
| 2 | Import latest `ShopifyProductAdd.V2.json` from repo |
| 3 | Confirm n8n **Shopify GraphQL enrich** uses **Shopify account** OAuth credential |
| 4 | Re-import `sheet-products.csv` if Disclosure formulas show `#ERROR!` |
| 5 | Run one test row; check **QA Issues** for `Shopify enrich:` messages |
| 6 | In Shopify product, verify **Category** (taxonomy) and **custom.disclosures** |

---

## Optional: use `shopify.disclosure` instead

That type expects a **JSON array of Disclosure metaobject GIDs**, not care text. You would need to:

1. Create **Disclosure** metaobject entries per care block
2. Change `scripts/n8n-shopify-organization.js` `METAFIELD_DEFS.disclosures` to `shopify` / `disclosure` / `list.metaobject_reference`
3. Resolve or create metaobject GIDs before `metafieldsSet`

For UK fashion care notes, `custom.disclosures` multi-line text is simpler and matches the sheet **Disclosures** column.
