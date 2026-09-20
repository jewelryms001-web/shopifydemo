# Shopify setup — Metafields, metaobjects & Category (BEACON BEE)

**Store:** `8kqexi-2j.myshopify.com`  
**Updated for Shopify admin UI (2025–2026):** Settings menu item is now **Metafields and metaobjects** — there is **no** separate **Custom data** button anymore. Same feature, new name.

---

## Quick map: what is automated vs one-time setup

| Item | One-time in Shopify admin | Automated by n8n workflow |
|------|---------------------------|---------------------------|
| Metafield definition `custom.disclosures` | **Yes — create once** (steps below) | Writes care text from sheet **Disclosures** column |
| `shopify.disclosure` (List of Disclosure) | Already on your store | **Not used** by workflow |
| Product **Category** (Standard taxonomy) | No definition needed | **Yes** — GraphQL `productSet` after product create |
| Category metafields (Fabric, Color, Neckline…) | Appear after category is set | **Not yet** — manual in product editor |
| Product type / tags / title / description | — | Yes (REST create + AI) |

Your sheet can show **PASS 90** and **LIVE_DRAFT** while Shopify Category and Disclosures look empty — usually because `custom.disclosures` was never created, or GraphQL enrich failed silently.

---

## Part A — Create the Disclosures metafield (one-time, ~3 min)

Shopify help (current): [Creating custom metafield definitions](https://help.shopify.com/en/manual/custom-data/metafields/metafield-definitions/creating-custom-metafield-definitions)

### Exact clicks in your admin

1. Open **Shopify admin** → bottom-left **Settings** (gear icon).
2. Click **Metafields and metaobjects** (not “Custom data”).
3. Under **Metafield definitions**, click **Products** (your store shows **6** — you are adding a 7th).
4. Click **Add definition** (top right, black button).
5. Fill in:
   - **Name:** `Disclosures (workflow)` (any label you like)
   - **Namespace and key:** click to edit → **Namespace** `custom`, **Key** `disclosures`  
     Full identifier must be **`custom.disclosures`**
   - **Type:** click **Select type** → search **Multi-line text** → select it
   - **Description (optional):** `Care and fit notes from automation sheet`
6. Optional toggles:
   - **Filter on the product list** — ON if you want to filter products by this field
   - **Storefront API access** — ON only if your theme needs it on the live site
7. Click **Save**.

### Do NOT confuse with your existing field

You already have:

| Field | Namespace.key | Type |
|-------|---------------|------|
| Pinned “Disclosures” | `shopify.disclosure` | List of Disclosure (metaobject) |
| **Workflow needs** | `custom.disclosures` | Multi-line text |

The workflow writes **plain care text** to `custom.disclosures`. The pinned `shopify.disclosure` will stay at **“Used in: 0 products”** until you manually link Disclosure metaobjects — that is expected.

### Alternative path (from a product page)

1. **Products** → open any product → scroll to **Metafields**
2. Click **Add definition** → same fields as above (`custom` / `disclosures` / Multi-line text)

---

## Part B — Product Category (automated + how to verify)

Shopify help: [Shopify's Standard Product Taxonomy](https://help.shopify.com/en/manual/products/details/product-category)

### What “Category” means in Shopify

- **Category** = Shopify **Standard Product Taxonomy** (e.g. Apparel → Clothing tops → **Shirts**)
- **Not** the same as your sheet column **Product category** (`Men > Shirts > Linen` — that is your merchandising path)
- **Not** legacy **Product type**

### Where to look after a workflow run

1. **Products** → open the draft (e.g. `mens-lightweight-linen-summer-shirt`)
2. Right column → **Product organization** → **Category**
3. You should see a taxonomy breadcrumb like **Shirts** (not blank / not only “Uncategorized”)

**Give it a moment:** after n8n runs **Shopify GraphQL enrich**, refresh the product page (F5). Category is set in a **second API call** after REST create — it will not appear on the first save.

### What the workflow does automatically

For `Men > Shirts > Linen` + linen shirt URL, maps to:

`gid://shopify/TaxonomyCategory/aa-1-13-8` (**Shirts** — not T-Shirts)

Word-boundary rules prevent `shirt` matching inside `t-shirt`. T-Shirts (`aa-1-13-7`) only when title/URL/tags contain `t-shirt`, `tshirt`, or `tee`.

| Sheet column | Role |
|--------------|------|
| **Product category** | Auto keyword match (`shirt`, `jean`, `dress`, …) |
| **Shopify Category** (column AI) | Optional override — paste full GID if auto-match is wrong |

GraphQL step in n8n: **Prepare Shopify GraphQL enrich** → **Shopify GraphQL enrich** → **Parse GraphQL enrich result**

### If Category is still empty

1. In n8n execution, check **Route GraphQL enrich** — output **0** (top) must reach **Shopify GraphQL enrich**. Old **Needs GraphQL enrich?** IF nodes often skipped GraphQL even with data — delete that IF and re-import latest workflow.
2. Open **Parse GraphQL enrich result** → check `graphql_errors` and `graphql_ok`
3. On latest workflow, **QA Issues** on the sheet row may show `Shopify enrich: …`

Common fixes:

| Error / symptom | Fix |
|-----------------|-----|
| Metafield definition not found | Complete **Part A** (`custom.disclosures`) — one failed metafield can block the combined mutation |
| Access denied / scope | Re-authorize Shopify app with **write_products** |
| HTTP node has no credential | **Shopify GraphQL enrich** node → connect **Shopify account** OAuth |
| Wrong category | Paste correct GID in **Shopify Category** column |

### Category metafields (Fabric, Color, Neckline, Target gender…)

After Category is set, Shopify shows **Category metafields**. Each value is a **metaobject reference** (not plain text).

| Field | Automated? |
|-------|------------|
| Category taxonomy | **Yes** |
| `custom.disclosures` | **Yes** |
| Color, Fabric, Neckline, Target gender | **No** — manual in admin for now |

### Disclosures on the live product page

Admin shows **Disclosures (workflow)** filled, but the storefront will not display it until:

1. **Metafields and metaobjects → Products → Disclosures (workflow)** → **Storefront API access** ON
2. Theme product template includes `product.metafields.custom.disclosures` (Liquid block)

The empty **Disclosures** row (`shopify.disclosure`) is a different field — ignore unless you build metaobject links.

---

## Part C — How automation works (end-to-end)

```
Sheet row (Disclosures + Product category)
    ↓
REST: Create a product (title, variants, images — no taxonomy category)
    ↓
GraphQL: productSet → Category GID
GraphQL: metafieldsSet → custom.disclosures = Disclosures column text
    ↓
Upload image, update sheet → LIVE_DRAFT
    ↓
QA Issues shows "Category set: gid://…" or "Shopify enrich: error message"
```

### Sheet columns that drive this

| Column | Example | Used for |
|--------|---------|----------|
| **Product category** | `Men > Shirts > Linen` | Category keyword match |
| **Disclosure preset ID** | `uk-shirts` | Lookup in DisclosureLibrary |
| **Disclosures** | `Care: Machine wash at 30°C…` | `custom.disclosures` metafield |
| **Shopify Category** | (empty or GID) | Override taxonomy |

Disclosure text comes from **DisclosureLibrary** tab formulas — edit the library CSV, not every product row.

---

## Part D — Fix wrong category (T-Shirts → Shirts)

**Quick fix — sheet + GraphQL only:**  
Paste in **Shopify Category** (column AI): `gid://shopify/TaxonomyCategory/aa-1-13-8`  
Re-run **Shopify GraphQL enrich** only.

**Or in admin:** Product → **Category** → **Shirts in Clothing Tops** → Save.

## Part E — Fix your existing Mango linen product

1. `custom.disclosures` definition (Part A) — done ✓
2. Re-import latest `ShopifyProductAdd.V2.json` (taxonomy + Route GraphQL enrich)
3. Fix category to Shirts (Part D) if it shows T-Shirts
4. Turn **Storefront API access** ON for disclosures if you need care text on the live product page

---

## Checklist before next test row

- [ ] **Settings → Metafields and metaobjects → Products →** definition `custom.disclosures` exists (Multi-line text)
- [ ] n8n workflow imported from repo (`ShopifyProductAdd.V2.json`)
- [ ] **Shopify GraphQL enrich** node has **Shopify account** credential
- [ ] **DisclosureLibrary** tab imported (`sheet-disclosure-library.csv`)
- [ ] Run one row → check **QA Issues** for `Shopify enrich:` or `Category set:`
- [ ] Open product → **Product organization → Category** + **Metafields → custom.disclosures**

---

## Optional: use `shopify.disclosure` instead

That field expects a **JSON array of Disclosure metaobject GIDs**, not care text. You would need to create Disclosure metaobject entries per block and change `scripts/n8n-shopify-organization.js`. For UK fashion care notes, **`custom.disclosures`** is the right fit.

---

## Official Shopify links

- [Metafields and metaobjects (manual)](https://help.shopify.com/en/manual/custom-data)
- [Creating custom metafield definitions](https://help.shopify.com/en/manual/custom-data/metafields/metafield-definitions/creating-custom-metafield-definitions)
- [Standard Product Taxonomy / Category](https://help.shopify.com/en/manual/products/details/product-category)
- [productSet GraphQL](https://shopify.dev/docs/api/admin-graphql/latest/mutations/productSet) (what n8n uses for Category)
