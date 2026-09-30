# Deploy the portal on Render (Node — not Python)

Production portal: **Next.js** in `apps/portal`. There is **no** root `requirements.txt` and no Python app.

If the build log shows:

```text
Using Python version …
Running build command 'pip install -r requirements.txt'…
ERROR: Could not open requirements file: 'requirements.txt'
```

the **Render web service is misconfigured** (often an old “Python 3” service). Fix the service settings — do not add a fake `requirements.txt`.

## Correct settings (Dashboard → **shopifyProAdd** → Settings)

| Field | Value |
|--------|--------|
| **Language / Runtime** | **Node** (not Python) |
| **Root Directory** | `apps/portal` |
| **Build Command** | `npm ci && npm run build` |
| **Start Command** | `npm start` |
| **Branch** | `main` for production, or your feature branch to test (e.g. `Cloudbatch-peek-gender-6a4f`) |

**Environment variables** (minimum for n8n mode — see `docs/N8N-PORTAL-WEBHOOK-SETUP.md`):

- `DATABASE_URL` — Render Postgres (Internal URL is fine)
- `NODE_VERSION` = `22` (optional but recommended)
- `N8N_WEBHOOK_URL`, `N8N_WEBHOOK_SECRET`
- `GOOGLE_SHEETS_ID`, `GOOGLE_SHEETS_RANGE`, `GOOGLE_SERVICE_ACCOUNT_JSON`
- `PORTAL_SESSION_SECRET` (or reuse `N8N_WEBHOOK_SECRET`)

After saving, **Manual Deploy → Clear build cache & deploy**.

## Blueprint (optional)

Repo root [`render.yaml`](../render.yaml) describes the same Node service (`runtime: node`, `rootDir: apps/portal`). New services can be created from **Blueprint**; an existing service must be edited manually unless you recreate it from the blueprint.

## What happens on start

`npm start` runs `prisma migrate deploy` then `next start`. New migrations on your branch (e.g. `batch_items.peek_json`) apply automatically on deploy.

## Quick sanity check after deploy

- `https://shopifyproadd.onrender.com/product` — portal loads
- Sign in → **Batch** → Check URLs (needs `DATABASE_URL`)
- Build log should show **Node**, `npm ci`, `next build` — not Poetry/pip
