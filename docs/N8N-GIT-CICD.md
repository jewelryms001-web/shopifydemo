# n8n + Git CI/CD

Git holds the **source of truth** for workflow logic. n8n **runs** the workflow. Python patch scripts **compile** JS into `ShopifyProductAdd.V2.json`.

> **n8n free plan (no API key):** use **`docs/N8N-MCP-CURSOR.md`** to connect Cursor via MCP, and **import** `ShopifyProductAdd.V2.json` manually after pulls from `main`. GitHub CI still runs tests; auto-deploy needs API access on a paid plan.

## Loop (developers)

```text
Edit scripts/*.js  →  python3 scripts/patch-internal-sku.py  →  commit  →  push main
                                                              ↓
                                                    GitHub Actions (CI)
                                                              ↓
                              optional: deploy-n8n job updates your n8n workflow via API
```

## One-time: connect GitHub → n8n

### 1. n8n API key

In n8n: **Settings → n8n API** → create an API key.

### 2. Workflow ID

Open **ShopifyProductAdd.V2** in n8n. The URL contains the workflow id, e.g.  
`https://<your-n8n>/workflow/AbCdEf123` → `N8N_WORKFLOW_ID=AbCdEf123`.

### 3. GitHub repository secrets

In GitHub: **Settings → Secrets and variables → Actions** → add:

| Secret | Example |
|--------|---------|
| `N8N_BASE_URL` | `https://your-name.app.n8n.cloud` (no trailing slash) |
| `N8N_API_KEY` | key from step 1 |
| `N8N_WORKFLOW_ID` | id from step 2 |

After the next push to **main**, the **deploy-n8n** job runs `scripts/push-workflow-to-n8n.py`. If secrets are missing, CI still passes and deploy is skipped.

### 4. Credentials in n8n (unchanged after deploy)

API deploy updates **nodes and code**, not credentials. Keep these names in n8n:

| Type | Name |
|------|------|
| Google Sheets | `Google Sheets account` |
| Shopify | `Shopify account` |
| Photoroom | `Photoroom Header Auth` |
| HTTP Query Auth | `Browserless API` (token param) |

Re-attach credentials once if a new workflow was created from scratch.

## Manual deploy (no API)

1. Pull latest `main`.
2. Import **ShopifyProductAdd.V2.json** in n8n (**Workflows → Import from file**).
3. Choose **Replace** existing workflow if prompted.

## Local test before push

```bash
node scripts/test-internal-sku.js
node scripts/test-shopify-variants.js
python3 scripts/patch-internal-sku.py
git diff ShopifyProductAdd.V2.json   # should be empty if JSON already committed
```

## Optional: GitHub webhook → n8n (notify only)

If you prefer **manual import** but want a ping on every merge:

1. Add an n8n **Webhook** workflow (POST).
2. GitHub **Settings → Webhooks** → payload URL = webhook URL, event **Push** to `main`.
3. n8n sends you email/Slack: “Import `ShopifyProductAdd.V2.json` from main.”

Full auto deploy uses the **GitHub Actions + API** path above, not a raw git clone inside n8n (n8n Cloud does not mount your repo).

## Branch / PR workflow

- Feature branches: open PR → **CI** runs tests + checks committed JSON matches patches.
- Merge to **main** → CI + optional n8n deploy.
