# Lookups tab + when scrape fails

## Plain-language flow

```
Portal Run  →  writes starter pack (lookups)  →  Google Sheet
                    ↓
              n8n scrape (may fail or be thin)
                    ↓
              AI copy + image + Shopify draft
```

**Lookups are the safety net.** They run first from the **URL** (and can use **title/description** in the Lookups tab preview). They set:

| Sheet field | What it drives in Shopify |
|-------------|---------------------------|
| Vendor | Brand on the draft |
| Type / Product category | Shopify **Type** |
| Collection | Collection tag / handle |
| Option 1/2 + values | Variant **Size / Color** when scrape has no matrix |
| Prompt ID | Which AI instructions n8n uses |
| Shopify Category | Taxonomy GID (GraphQL enrich after create) |

If scrape returns nothing useful, the row still has Type, variants, prompt, and taxonomy — so the pipeline can continue (you may need a **Product image URL** or a successful image step for QA).

## Lookups tab (portal)

- **Test a URL** — see the starter pack and which rule matched before you Run.
- **Edit tables** — changes save to Postgres (`lookup_datasets`) when `DATABASE_URL` is set; the next Run uses them without redeploy.
- **Seed once** after migrate: `cd apps/portal && npx tsx ../../scripts/seed-portal-lookups.ts`

Sign in as QA tester to use the tab (same as Run).

## Matching rules (product type / collection rows)

CSV columns: `keyword`, `match_where` (`url` | `title` | `any`), `priority`, `gender`, `product_type`, `variant_profile`, `collection_handle`, `shopify_taxonomy_keyword`.

Lower **priority** number wins; longer keyword wins ties. **Title** rules only match when title text is in the search string (portal Run uses URL only today; n8n scrape can fill title before later steps).
