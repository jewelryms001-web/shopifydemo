# Batch Shopify images — wiring (n8n Cloud)

Split In Batches v3 (n8n Cloud 2.42) has two outputs, and the **indexes are easy to swap**:

| Canvas | Output index | Name | Connect to |
|--------|----------------|------|------------|
| **Top** | 0 | **done** | **Shopify image result** only |
| **Bottom** | 1 | **loop** | **Download ImgBB for Shopify** |

If the bottom (loop) output goes to **Shopify image result**, that node runs immediately with the Cloudinary URL and reports `expected 3 Shopify image uploads, got 0`. Upload never runs.

## Correct wiring

```
List product images for Shopify (3 items)
        ↓
    Batch Shopify images  (batch size 1)
        │
        ├── BOTTOM / loop  ──→  Download ImgBB for Shopify
        │                        → Prepare Shopify image upload
        │                        → Upload image to Shopify (HTTP)
        │                        → Remember Shopify image upload
        │                        → Wait after Shopify image (2.5s)
        │                        └──→ (back into Batch Shopify images)
        │
        └── TOP / done     ──→  Shopify image result
                                 → Update sheet Shopify URLs
                                 (STOP — do not connect to Wait)
```

## Wrong wiring

- **Loop (bottom)** → Shopify image result  
  → error `got 0` uploads, input is still the Cloudinary `image_url`.
- **Done** → Download, or Update sheet → Wait  
  → sheet can show the front Cloudinary URL and `Batch run = DONE` with an empty Shopify media library.

## How to verify one run

1. **List product images** → **3 items**, different `image_url` (front / side / material).
2. **Upload image to Shopify** → **3 executions** (one per loop), each with `{ image: { src: "https://res.cloudinary.com/..." } }`.
3. **Shopify image result** → `shopify_image_urls` contain `cdn.shopify.com`.
4. Sheet **Shopify Image URL** should be **cdn.shopify.com**, not `res.cloudinary.com`.

## Sheet `Batch run`

Unrelated to this node. One **GO** per product; **Batch Shopify images** only loops **3 photos for that one product**.
