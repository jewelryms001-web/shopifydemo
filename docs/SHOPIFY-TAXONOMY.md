# Shopify product taxonomy (official GIDs)

You do **not** guess category IDs forever. **Search once** with Shopify’s Admin GraphQL `taxonomy` API, save results in git, then the workflow uses that JSON.

## 1. One-time API access

1. Shopify Admin → **Settings → Apps and sales channels → Develop apps** → create app.
2. Enable **Admin API** scope: `read_products` (taxonomy is under product catalog).
3. Install app → copy **Admin API access token** (`shpat_…`).

```bash
export SHOPIFY_STORE=0kaz4e-ru.myshopify.com
export SHOPIFY_API_VERSION=2026-10
export SHOPIFY_ADMIN_TOKEN=shpat_your_token_here
```

Never commit the token.

## 2. Search taxonomy (jeans, pants, t-shirt, …)

```bash
python3 scripts/fetch-shopify-taxonomy.py jeans pants "t-shirt" dress hoodie sneakers
```

This runs:

```graphql
query TaxonomySearch($search: String!) {
  taxonomy {
    categories(first: 50, search: $search) {
      edges {
        node {
          id
          name
          fullName
          isLeaf
        }
      }
    }
  }
}
```

Results are printed and stored under `discovered` in **`lookup/shopify-taxonomy-gids.json`**.

To map a search term to a keyword automatically (pick node named `Jeans`):

```bash
python3 scripts/fetch-shopify-taxonomy.py jeans --pick Jeans
```

Edit **`keywords`** in that JSON manually if you prefer a different `fullName` (e.g. leaf vs parent).

## 3. Sync into workflow code

```bash
python3 scripts/sync-taxonomy-gids-to-org.py
python3 scripts/sync-org-to-workflow.py   # if present
python3 scripts/patch-internal-sku.py     # re-bakes ShopifyProductAdd.V2.json
```

- **`lookup/shopify-taxonomy-gids.json`** — source of truth (safe in git).
- **`scripts/n8n-shopify-organization.js`** — `ORG.TAXONOMY_GIDS` + `SHIRTS` / `TSHIRTS` / `OUTERWEAR` constants.
- **`ShopifyProductAdd.V2.json`** — re-import into n8n after sync.

Runtime matching still uses **`ORG.TAXONOMY_RULES`** (regex order: dresses before shirts, etc.). The JSON only supplies **which GID** each keyword maps to.

## 4. Sheet override

Column **Shopify Category** — paste full GID, e.g. `gid://shopify/TaxonomyCategory/aa-1-13-1`. That **wins** over auto-map.

## 5. Docs

- [taxonomy query](https://shopify.dev/docs/api/admin-graphql/latest/queries/taxonomy)
- Store metafields: `docs/SHOPIFY-METAFIELDS-SETUP.md`
