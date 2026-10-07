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

On **Generate mannequin view**:

1. Credential: **Use Gateway credits**
2. Model: cheapest available (e.g. **GPT Image Mini**, low quality, **1024×1024**)
3. Prompt: `={{ $json.prompt }}` (from Build node — do not paste the front URL here)

n8n Variable: **`IMGBB_API_KEY`** (or replace key expression on Upload AI view node).

## Duplicate-URL bug (Cloudflare / wrong mode)

If **Generate** or **Upload** runs **once for all items**, n8n may upload the **same** binary three times. **Pack gateway mannequin views** throws:

`Three views must have three different URLs`

Fix: set **Run once for each item** on OpenAI + ImgBB upload nodes.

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
