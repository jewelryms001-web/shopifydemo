# Batch quick test (5 URLs, portal → n8n)

Portal **Quick test** mode on the Batch tab:

- Paste up to **5** competitor URLs (auto-normalized to one per line).
- **Check URLs** / **Recheck** against Postgres (history, already running).
- **Run batch** uses **n8n runs at a time** on the Batch tab (your choice 1–5 for quick test). Example: 5 URLs with **4** slots → four webhooks now, fifth when one finishes.

## Concurrency (n8n + Shopify)

| Control | Meaning |
|---------|---------|
| **Batch tab → n8n runs at a time** | Stored on the batch as `concurrency_limit` (main control). |
| `BATCH_QUICK_CONCURRENCY` | Fallback only when an API client omits `concurrencyLimit` (quick). |
| `BATCH_CSV_CONCURRENCY` | Fallback for full batch API clients (default 1). |

Flow:

1. Portal claims a `pending` item → sheet prep → `POST` n8n webhook → item `running`.
2. While in-flight count ≥ limit, other items stay `pending`.
3. When the portal marks an item **complete** or **failed** (sheet sync), it starts the next `pending` item.
4. Saved batch poll (`GET /api/batches/:id`) also calls the dispatcher so the queue moves without keeping the tab open.

**Shopify (theoretical):** each product run issues many REST/GraphQL calls (create, images ~2.5s apart, variant stock one-by-one). n8n already serializes images and stock **inside** one execution. Quick batch default **5** means five full pipelines can overlap on the store — watch n8n for **429**; set `BATCH_QUICK_CONCURRENCY=1` if you need serial.

**n8n Cloud:** your plan caps concurrent workflow executions — quick batch with 5 URLs uses up to **5 n8n slots** when the default is left alone.

ImgBB and sheet `GO` schedule are **not** part of this path; images go through **Cloudinary** in the live workflow, and status lives in **Postgres** + sheet mirror for n8n.