# n8n: Cloudinary instead of ImgBB

ImgBB HTTP nodes are replaced with **Code** nodes that upload via Cloudinary’s signed API (same pattern as the portal).

## n8n variables (required)

On **n8n Cloud**, Code nodes **cannot read `$env`** (`N8N_BLOCK_ENV_ACCESS_IN_NODE`). Credentials must live in **Settings → Variables** only (`$vars`).

In **n8n Cloud → Settings → Variables**, add:

| Variable | Value |
|----------|--------|
| `CLOUDINARY_URL` | `cloudinary://API_KEY:API_SECRET@CLOUD_NAME` |

Optional:

| Variable | Default |
|----------|---------|
| `CLOUDINARY_FOLDER` | `shopify-n8n` (Photoroom path) / `shopify-n8n-ai-views` (mannequin path uses this name in AI upload script) |

Alternatively set **`CLOUDINARY_CLOUD_NAME`**, **`CLOUDINARY_API_KEY`**, **`CLOUDINARY_API_SECRET`** instead of `CLOUDINARY_URL`.

**Do not commit API secrets to git.** On n8n Cloud, do **not** rely on environment variables inside Code nodes — use **Variables** only.

## Nodes renamed

| Old | New |
|-----|-----|
| Upload to ImgBB | **Upload to Cloudinary** |
| Upload AI view to ImgBB | **Upload AI view to Cloudinary** |
| Merge ImgBB view metadata | **Merge Cloudinary view metadata** |

Scripts to paste (branch `Clouddocs-price-and-ai-views-6a4f`):

- `scripts/n8n-upload-to-cloudinary.js` — mode **all items**
- `scripts/n8n-upload-ai-view-to-cloudinary.js` — mode **each item**
- `scripts/n8n-merge-cloudinary-view-meta.js` — mode **each item**

Apply workflow JSON: run `python3 scripts/patch-n8n-imgbb-to-cloudinary.py` or re-import `PortalShopiProAddV5.10.7.json`.

## Sheet / reuse

**Generated Image URL** on the sheet can still be any HTTPS URL (Cloudinary `res.cloudinary.com/...`). **Reuse ImgBB image** node name is unchanged — it reuses whatever URL is already on the row.

## Rotate keys

If an API secret was ever pasted in chat or committed, rotate it in the [Cloudinary console](https://console.cloudinary.com/) and update `CLOUDINARY_URL` in n8n.
