# Batch quick test (5 URLs, portal → n8n)

Portal **Quick test** mode on the Batch tab:

- Paste up to **5** competitor URLs (auto-normalized to one per line).
- **Check URLs** / **Recheck** against Postgres (history, already running).
- **Run batch** starts n8n with a **concurrency limit** (default **1** pipeline at a time on the store).

## Concurrency (n8n + Shopify)

| Env | Default | Meaning |
|-----|---------|---------|
| `BATCH_QUICK_CONCURRENCY` | `1` | Max simultaneous n8n executions per quick batch (1–5). |
| `BATCH_CSV_CONCURRENCY` | `1` | Same for CSV / full batch (1–30). |

Flow:

1. Portal claims a `pending` item → sheet prep → `POST` n8n webhook → item `running`.
2. While in-flight count ≥ limit, other items stay `pending`.
3. When the portal marks an item **complete** or **failed** (sheet sync), it starts the next `pending` item.
4. Saved batch poll (`GET /api/batches/:id`) also calls the dispatcher so the queue moves without keeping the tab open.

**Shopify (theoretical):** each product run issues many REST/GraphQL calls (create, images ~2.5s apart, variant stock one-by-one). n8n already serializes images and stock **inside** one execution. The portal limit caps **how many full pipelines** hit the same store at once. Default **1** keeps REST near ~4 req/s variant patch headroom; **2–3** is a reasonable pilot; **5** parallel full runs is possible on higher plans but watch **429** in n8n logs.

**n8n Cloud:** your plan caps concurrent workflow executions — a quick batch of 5 with concurrency 1 still uses at most one slot at a time.

ImgBB and sheet `GO` schedule are **not** part of this path; images go through **Cloudinary** in the live workflow, and status lives in **Postgres** + sheet mirror for n8n.