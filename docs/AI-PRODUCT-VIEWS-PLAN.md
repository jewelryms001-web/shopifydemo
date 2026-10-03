# AI product views — front (your model), back, material

**A1 (sheet + portal schema):** built on branch `Clouddocs-price-and-ai-views-6a4f` — new columns in `sheet-products.csv`, portal types, clear/preserve on RETRY, n8n writes `Generated Front URL` + `Image views status = PHOTOROOM_FRONT` alongside legacy `Generated Image URL`. Live Google Sheet: insert the five new headers before `Generated Image URL` on Master_Sheetv1 (or re-import row 1 from CSV).

Clients asked for this on top of the current run, including batch, and it has to fit a later multi-tenant portal.

## What the client wants

When a competitor product is fetched, the run should produce three new pictures at that moment. Not a photoshoot, and not the competitor’s photo on the Shopify draft.

| View | What it is |
|---|---|
| **Front** | The garment on a person, using a **face the client uploads**. Not the face from the competitor site. |
| **Back** | Same garment, back view, same model. |
| **Material** | Close-up of the fabric (lace, mesh, denim, rib) so the texture is visible. |

The competitor image is only a reference for cut, colour, and fabric. The pictures that go to Shopify are generated.

## What the run does today

One path, one picture:

```
Scrape product image
  → Analyze image (vision, for the listing text)
  → Photoroom (background off the competitor photo)
  → ImgBB
  → Generated Image URL
  → that one file on the Shopify draft
```

Photoroom does not change the model’s face, and it cannot invent a back or a cloth close-up. There is one column, `Generated Image URL`. Batch runs that same path once per URL. There is no per-tenant face library. One sheet, one Photoroom key, one ImgBB key.

## Runtime, per product

After scrape and audience are known, and before the Shopify image upload:

1. Take the best scraped product image (front if the page has several).
2. Take the **model face** chosen for this run (see tenants below).
3. Call the image model three times, or one call that returns three frames if the provider allows it:
   - Front: garment from the reference, worn, face locked to the uploaded face, plain studio background, no logos, no competitor brand text.
   - Back: same garment and same person, turned around. If the reference has no back photo, say so in the prompt and still generate a plausible back from the front (neckline, sleeves, length).
   - Material: tight crop of the cloth, colour matched to the reference, no face.
4. Store three stable URLs (ImgBB or, later, tenant file storage).
5. Shopify product images, in order: front (featured), back, material.
6. Sheet columns:

| Column | |
|---|---|
| `Generated Front URL` | |
| `Generated Back URL` | |
| `Generated Material URL` | |
| `Image views status` | `PENDING` / `READY` / `FAILED` plus a short reason |
| `Model face ID` | which uploaded face was used |

`Generated Image URL` stays as an alias of the front URL so the current Shopify upload node keeps working until it is taught to send three images.

**If generation fails:** do not put the competitor photo on the draft. Write `Image views status = FAILED` and continue the listing (title, variants, price) so one bad image does not throw away the row. The portal shows the failure on that URL. A later retry only regenerates images and reuses the ImgBB files that already succeeded (same idea as keeping `Generated Image URL` on RETRY today).

**Copyright.** The prompt must ask for a new photograph of the garment, not a copy of the competitor pixels. The face image is one the client has the right to use. We do not crop the competitor model’s face and reuse it.

## Where the face comes from

The client provides the face. The portal stores it. The run only reads it.

- **A2 (pilot):** Connect tab → **Model faces** — CRUD by **Men / Women / Kids / Unisex**. Portal uploads to **ImgBB** via `IMGBB_API_KEY` on Render, saves URL + `mf_…` id in Postgres. Sheet prep writes **`Model face ID`** only. n8n product-run Photoroom still uses its own ImgBB credential until generation moves to the portal worker.
- Upload on a **Models** area (later, under Connect): name, photo, “we have rights to this face” tick. At least one face required before a run that asks for views.
- Product tab and each batch row: pick a face, or “use the tenant default”.
- The face file is not a sheet column full of image bytes. The sheet stores `Model face ID` only. The worker loads the file from storage.

## Batch

A batch of 30 URLs is 90 images. That is the cost and the time.

- **Concurrency stays 1 product at a time** for the pilot (same as batch dispatch now). Inside that product, the three views can run together.
- Check URLs does not generate images. It only shows the grid of views that **will** be made, the face that will be used, and a count: `30 products × 3 images`.
- Run batch writes `Model face ID` on the row, then the worker generates during that URL’s turn.
- The live batch panel, per URL: Front / Back / Material, each `waiting` | `ready` | `failed`, with a thumbnail when the URL exists.
- One view failing marks that view failed and still saves the other two. The row is not “done” for images until all three are ready or the user accepts a partial set (portal tick, off by default).
- Optional tenant switch later: `front only` to cut cost. Default for this client is all three.
- Retries: skip views that already have a URL. Do not call the image model again for those.

Budget note to show before Run batch: image-model price × 3 × URL count. The portal does not have to bill it in v1. It does have to show the count so a 30-URL run is not a surprise.

## Multi-tenant (later, same shape now)

The pilot is still one account and one sheet. The data shape should not have to change when a second store arrives.

| Thing | Pilot (now) | Later |
|---|---|---|
| Face library | One list on the portal | `model_faces` rows with `tenant_id`. Tenant A cannot pick Tenant B’s face. |
| Image-model key | One platform key | Per-tenant key, or one key with usage stored per `tenant_id` so the bill can be split. |
| Files | ImgBB URLs on the sheet | Object storage prefix `tenant/{id}/views/{job}/front.jpg`. Sheet or DB holds the URL. |
| Sheet | Today’s Master sheet | One sheet per tenant, or no sheet once runs live in Postgres. Columns above stay the same either way. |
| Batch | `batches.tenant_id` is already `default` | Face picker and image jobs filter on that id. A batch never mixes tenants. |

n8n should not hold the face file or the provider key inside the workflow JSON. The portal (or a small image worker the portal calls) owns the call. n8n keeps doing scrape, copy, QA, and Shopify create, and attaches the three URLs the worker wrote. That way a second tenant does not mean a second copy of the workflow.

## Build order

1. ~~Document and sheet columns only (this file). No provider call yet.~~ **Done (A1).**
2. **In progress (`Cloudproduct-views-gen-6a4f`):** portal `POST /api/internal/generate-product-views` (OpenAI + ImgBB), n8n after **Analyze image**; Photoroom fallback if portal fails. Shopify draft gets **front** via existing upload; back/material on sheet (multi-attach next).
3. Batch: face on each row, live Front / Back / Material status, retry skips finished views.
4. Tenant id on faces and on stored files when the second store exists. No change to the three view types.

## No competitor product image (today’s n8n JSON)

After scrape, **`Has product image?`** splits the run:

| Branch | What happens |
|--------|----------------|
| **Has URL** | Download → **Analyze image** (vision JSON) → Photoroom → ImgBB → listing AI uses verified image facts. |
| **No URL** | **Prepare scrape blocked** → sheet `Scrape Status = SCRAPED_NO_IMAGE`, `QA Status = BLOCKED_NO_IMAGE`, `Status = NEEDS_IMAGE` (or `NEEDS_BROWSER` on bot sites). **Analyze image does not run.** Listing AI still runs from scrape text only — no vision block. |

So the workflow **does not** call the vision node without an image; it **blocks QA** and stops before Photoroom/Shopify image steps until you paste **Product image URL** or fix scrape (Force browser, Browserless).

**Track A (AI views from your model face):** If scrape has **no** garment reference image, generation should **not** fall back to competitor photos. Plan: set `Image views status = FAILED (NO_REFERENCE_IMAGE)`, still allow copy/variants if you want, or block Run in the portal when peek shows no image. That gate is **A2+**; A1 columns only.

## Client shoot workflow (Track B — portal `e6dd527+`)

| Input | Where |
|--------|--------|
| Model **front** + optional **¾, side, material** refs | Connect → Model faces (Postgres) |
| Product **flat / mannequin** | Sheet **Product reference URL** (else scrape **Product image URL**) |
| Scenes | Sheet **Image scene preset** or env `PORTAL_AI_SCENES` — `studio_catalog`, `outdoor_lifestyle`, `casual_streetwear`, `premium_fashion` |
| Outputs | Primary **Generated Front/Back/Material URL** (studio first); extra scenes in **Generated scene URLs** JSON |
| Provider | Gemini vision + **Leonardo** (`krea-2-turbo` fast credits) or Gemini Nano Banana image |
| Upscale | `PORTAL_IMAGE_UPSCALE=replicate` + `REPLICATE_API_TOKEN` before ImgBB |

Consistency prompt: same face, garment design, colours, patterns; no competitor logos.

## Out of scope

- Using the competitor model’s face.
- Leonardo image reference / ControlNet upload (text prompts only in v1).
- Video.
- Replacing Photoroom for background cleanup of a real photo the client shot themselves. This plan is generated views. Photoroom can stay as a fallback path only if we explicitly turn generation off for a row.
