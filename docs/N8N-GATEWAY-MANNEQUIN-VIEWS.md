# n8n Gateway — mannequin 3 views (no portal HTTP)

Pilot path while Render keeps `PORTAL_AI_VIEWS_PROVIDER=mock`. Images are generated in **n8n Cloud** with **Gateway credits**, not the portal HTTP node.

## Flow

```text
Analyze image
  → Build mannequin view jobs          (1 run → 3 items: front, side, material)
  → Material uses source photo         (IF)
       true  → Join                     (material = the real photo, no OpenAI call)
       false → Generate mannequin view (front + side only, gpt-image-1-mini, quality low)
              → Join
  → Stamp view binary name
  → Pick side for angle check          (side file only)
  → Check side angle                   (front profile is rejected)
       side  → Release stamped views → Upload
       front → Prepare side retry      (competitor photo again, not the front file)
              → Retry side view → Check retried side angle
              → Apply side result       (still a front: Generated Back URL stays empty)
  → Upload AI view to Cloudinary       (Run once for **each** item)
  → Merge Cloudinary view metadata     (material URL is a center crop of the real photo)
  → Pack gateway mannequin views       (1 run — fails if 3 URLs are not unique)
  → Resolve product image → … → Shopify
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
| Material uses source photo | IF (`use_source_photo` = yes → Join, no → Generate) |
| Generate mannequin view | Run once for **each** item |
| Join mannequin views | Append, 2 inputs |
| Stamp view binary name | Run once for **each** item |
| Upload AI view to Cloudinary | Run once for **each** item |
| Merge Cloudinary view metadata | Run once for **each** item |
| Pack gateway mannequin views | Run once for **all** items |
| List product images for Shopify | Run once for **all** items |
| Download for Shopify | Run once for **each** item |

On **Generate mannequin view** (front and side only — this node edits the competitor photo):

1. Credential: **Use Gateway credits**
2. Resource **Image**, operation **Edit Image**
3. Model: **gpt-image-1-mini**
4. Prompt: `={{ $json.prompt }}`
5. Images → binary field **data**
6. Quality **low**, size **1024×1024**, **Input fidelity: low**

Gateway does not show **High** input fidelity for `gpt-image-1-mini`. Leave it on **low**. That setting is what keeps a 3-view run near a few cents. High fidelity and `gpt-image-1` (not mini) cost more and are not required for this path.

The material view does not call the model. It uploads the competitor photo and Cloudinary crops the center, so the check, stripe repeat, and colors are the original pixels.

Front and side prompts put the cloth rule **first** and **again at the end**. The edit runs **before** the listing title is rewritten, so the title is still the competitor title. “The Classic Short-Sleeve Shirt in Linen” and “Washed Poplin Shirt” do not say stripe or plaid. Cloth type comes from that title **or** from **Analyze image**.

**Analyze image** must return `surface` (`stripe`, `check`, `print`, or `solid`) and `surface_note`, with detail **high**. Detail low misses fine lines, and a one-word color in the old vision JSON (“white”, “blue”) makes the edit paint a solid shirt. The raw vision JSON is not pasted into the edit. Only `surface_note` is.

A stripe or check seen in the photo wins. A title that already says stripe or plaid is kept. **Solid is used only when Analyze image returns `surface: solid`.** Otherwise the edit is told to copy the cloth in the attached photo. The color name, including `Skywriting/multi`, is not written into the prompt as a dye color. High quality follows that name and paints a flat blue shirt. The word “pattern” in a title is not a print instruction.

- **Stripe** (title or color contains stripe or pinstripe): thin lines, same direction, thickness, and spacing as the attached photo. The prompt does not force the lines to be vertical. A slash colorway such as `White / Blue` names both colors and says both must stay visible on the body, sleeves, collar, and pocket. A plain white shirt or a plain blue shirt is a failed edit. Do not widen the lines into bold bands.
- **Check, plaid, gingham, tartan, or windowpane**: keep the grid, square size, and color order. Do not turn it into stripes or a solid.
- **Other print words**: keep that print and its scale.
- **Otherwise**: copy the cloth in the attached photo. Solid is used only when Analyze image returns `surface: solid`.

**Generated Back URL** is the side view. The column name is old. After the side file is created, Check side angle asks if it is a profile. A front-facing result is edited once more from the competitor photo. If that retry is still a front, the side file is dropped and Generated Back URL is left empty. The front URL is not copied into that column.

**Generated Material URL** is not drawn by Generate mannequin view. That item skips the model. Cloudinary crops the center of the competitor photo.

High and low quality both follow those words. The material view is a center crop of the downloaded product photo, so it stays exact. Front and side are an edit of that same file. On the Everlane linen (`White / Blue`) the front came back plain white and the side came back solid light blue. On the washed poplin check (`Skywriting/multi`) both views came back solid blue. The material crops still showed the real stripe and the real grid, so the download URL was the right photo. The edit had been told the cloth was solid.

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

## Portal progress bar stuck after the sheet says DONE

**Batch run**, **Shopify Image URL**, and **Shopify Product URL** sit in columns BG–BJ. A portal range of `Master_Sheetv1!A:BF` stops at **Model face ID**, so the poll never sees `Batch run = DONE` and the Processing button keeps spinning.

The portal now widens any range that ends before `ZZ`. Redeploy the portal on Render (no env edit required). The next poll of a row that already says DONE should leave Processing.

Draft create still happens before image uploads finish. **Update sheet Shopify draft URL** writes the admin product link after **Create a product**. **Update sheet Shopify URLs** sets **Batch run = DONE** and the image columns.

## Sheet columns

| Column | View |
|--------|------|
| Generated Front URL | Mannequin front |
| Generated Back URL | Side profile (column name legacy) |
| Generated Material URL | Center crop of the real product photo (not a new AI pattern) |
| Generated Image URL | Same as front (featured) |
| Image views status | `READY` when Pack succeeds |

## Portal

Redeploy Render so the sheet poll reads columns through **Batch run**. Prompt editing stays in the n8n Build node for this pilot.

## Photoroom fallback

This path sets `reused_photoroom: true` and skips Photoroom when Pack succeeds. Photoroom branch remains for failures (re-enable Portal HTTP or manual row).
