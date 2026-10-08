# Batch Shopify images — wiring (n8n Cloud)

Split In Batches has **two outputs**. If these are swapped, the sheet gets `DONE` and Cloudinary URLs **without any Shopify upload** (portal looks “stuck” or shows wrong images).

## Correct wiring

```
List product images for Shopify (3 items)
        ↓
Batch Shopify images  (batch size 1)
        │
        ├── LOOP output  ──→  Download ImgBB for Shopify
        │                      → Prepare Shopify image upload
        │                      → Upload image to Shopify (HTTP)
        │                      → Wait after Shopify image (2.5s)
        │                      └──→ (back into Batch Shopify images)
        │
        └── DONE output  ──→  Shopify image result
                               → Update sheet Shopify URLs
                               (STOP — do not connect to Wait)
```

## Wrong wiring (what you had)

- **Loop** → Shopify image result → Update sheet → Wait → Batch  
  → finishes the row immediately, **Upload never runs**, `Shopify Image URL` stays the **Cloudinary front URL**.

## How to verify one run

1. **List product images** → **3 items**, different `image_url` (front / side / material).
2. **Upload image to Shopify** → **3 executions** (one per loop), each with `{ image: { src: "https://res.cloudinary.com/..." } }`.
3. **Shopify image result** → `shopify_image_urls` contain `cdn.shopify.com`.
4. Sheet **Shopify Image URL** should be **cdn.shopify.com**, not `res.cloudinary.com`.

## Sheet `Batch run`

Unrelated to this node. One **GO** per product; **Batch Shopify images** only loops **3 photos for that one product**.
