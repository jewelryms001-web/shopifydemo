# n8n Gateway — mannequin 3 views (no portal HTTP)

Pilot path while Render keeps `PORTAL_AI_VIEWS_PROVIDER=mock`. Images are generated in **n8n Cloud** with **Gateway credits**, not the portal HTTP node.

## Flow

```text
Analyze image
  → Build mannequin view jobs     (1 run → 3 items: front, side, material)
  → Generate mannequin view       (OpenAI Image — Run once for **each** item)
  → Stamp view binary name
  → Upload AI view to ImgBB       (Run once for **each** item — response replaces json)
  → Merge ImgBB view metadata     (Run once for **each** item — re-attaches view_role)
  → Pack gateway mannequin views  (1 run — fails if 3 URLs are not unique)
  → Resolve product image → … → Shopify (List product images uses 3 distinct URLs)
```

**Portal generate AI views** is **not** on this path (no double generation).

## Apply repo patch

```bash
python3 scripts/patch-n8n-gateway-mannequin-views.py
python3 scripts/patch-n8n-multi-image-shopify.py
```

Re-import **`PortalShopiProAddV5.10.7.json`** into n8n (or sync your live workflow from git).

## n8n UI checks (required)

| Node | Mode |
|------|------|
| Build mannequin view jobs | Run once for **all** items |
| Generate mannequin view | Run once for **each** item |
| Stamp view binary name | Run once for **each** item |
| Upload AI view to ImgBB | Run once for **each** item |
| Merge ImgBB view metadata | Run once for **each** item |
| Pack gateway mannequin views | Run once for **all** items |
| List product images for Shopify | Run once for **all** items |
| Download ImgBB for Shopify | Run once for **each** item |

On **Generate mannequin view** (this node edits the competitor photo; it does not invent a new product from text alone):

1. Credential: **Use Gateway credits**
2. Resource **Image**, operation **Edit Image**
3. Model: **gpt-image-1-mini** (same Gateway model as before)
4. Prompt: `={{ $json.prompt }}`
5. Images → binary field **data** (Build mannequin view jobs attaches the competitor photo)
6. Quality **low**, size **1024×1024**, option **Input fidelity: high**

The prompt keeps the product the same (color, pattern, hardware, logos) and only changes the camera: front mannequin, side mannequin, material close-up. Raise quality from low to medium in this node if the mini model still softens small details.

n8n Variable: **`IMGBB_API_KEY`** (or replace key expression on Upload AI view node).

## Duplicate-URL bug (Cloudflare / wrong mode)

If **Generate** or **Upload** runs **once for all items**, n8n may upload the **same** binary three times. **Pack gateway mannequin views** throws:

`Three views must have three different URLs`

Fix: set **Run once for each item** on OpenAI + ImgBB upload nodes.

## Same front photo three times on Cloudinary

**Generate mannequin view** can show front, side, and material correctly while **Cloudinary** still stores the front file three times (three different URLs, one picture). Cause: `getBinaryDataBuffer(0)` always reads item 0. **Stamp view binary name** and **Upload AI view to Cloudinary** must use `$itemIndex`. Re-import the workflow or paste `scripts/n8n-stamp-view-binary.js` and `scripts/n8n-upload-ai-view-to-cloudinary.js`. Upload throws if side/material bytes match front.

## Same front image ×3 on Shopify draft

Your sheet can show **three different Cloudinary URLs** while Shopify still displays three identical photos if n8n reuses one binary across items. Fix (branch `Clouddocs-price-and-ai-views-6a4f`):

1. **List product images** outputs 3 items with distinct `image_url` values.
2. **Download … for Shopify** sets `upload_via_src: true` for multi-view (no binary).
3. **Prepare Shopify image upload** sets `shopify_image_payload` (`src` or `attachment`+`filename`). **Upload image to Shopify** JSON body (expression mode **on**):

   `={{ { image: $json.shopify_image_payload } }}`

   **Upload image to Shopify** must stay an **HTTP Request** node on n8n Cloud (Code nodes cannot call `httpRequestWithAuthentication`). The workflow uses **Batch Shopify images** (size 1) → Download → Prepare → HTTP upload → **Wait after Shopify image** (2.5s) → loop until all 3 URLs are uploaded. HTTP node: **Retry on fail** 5×, 3s wait (409 errors).

   JSON body (expression on): `={{ { image: $json.shopify_image_payload } }}`

   Re-import workflow JSON or run `python3 scripts/patch-n8n-multi-image-shopify.py`.

Re-paste `n8n-fetch-product-image-binary.js`, `n8n-prepare-shopify-image-upload.js`, and update the HTTP node body via `python3 scripts/patch-n8n-multi-image-shopify.py` or re-import `PortalShopiProAddV5.10.7.json`.

## Portal progress bar stuck after draft exists

The portal marks a Run complete only when **Shopify Product URL** (or **Batch run = DONE**) is on the sheet. Draft create happens before image uploads finish; without an early sheet write the UI keeps polling. The workflow node **Update sheet Shopify draft URL** writes the admin product link right after **Create a product**; the final **Update sheet Shopify URLs** still sets **Batch run = DONE** and image columns.

## Sheet columns

| Column | View |
|--------|------|
| Generated Front URL | Mannequin front |
| Generated Back URL | Side profile (column name legacy) |
| Generated Material URL | Fabric macro |
| Generated Image URL | Same as front (featured) |
| Image views status | `READY` when Pack succeeds |

## Portal

No portal code changes required for this pilot. Later: prompt CRUD on Connect, then optional HTTP gen again.

## Photoroom fallback

This path sets `reused_photoroom: true` and skips Photoroom when Pack succeeds. Photoroom branch remains for failures (re-enable Portal HTTP or manual row).
