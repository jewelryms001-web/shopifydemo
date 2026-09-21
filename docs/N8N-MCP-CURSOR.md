# n8n Cloud (free plan) + Cursor MCP

On **n8n free / starter**, **Settings → n8n API** is often unavailable. You can still connect **Cursor** to n8n using **instance-level MCP** (HTTP + Bearer token). That is **not** the same as Git push deploy — use **import JSON** or an agent with MCP tools to run workflows.

Official reference: [MCP Server Trigger](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-langchain.mcptrigger/) and n8n **Settings → MCP**.

---

## 1. Enable MCP in n8n Cloud

1. Log in: `https://baryon74.app.n8n.cloud` (your instance).
2. Open **Settings** (user menu) → **MCP** (or **Instance MCP** / **MCP access**).
3. Turn **MCP access** on.
4. Choose which **workflows** are allowed for MCP (e.g. **ShopifyProductAdd.V2**).
5. Create or copy an **MCP access token** (Bearer).  
   - Treat it like a password. **Never commit it to GitHub.**

**Instance MCP URL** (yours):

```text
https://baryon74.app.n8n.cloud/mcp-server/http
```

---

## 2. Add MCP in Cursor (global config)

1. **Cursor** → **Settings** → **MCP** → **Edit configuration** (opens `mcp.json`).
2. Add a server block (use your real token only in this local file):

```json
{
  "mcpServers": {
    "n8n-mcp": {
      "type": "http",
      "url": "https://baryon74.app.n8n.cloud/mcp-server/http",
      "headers": {
        "Authorization": "Bearer YOUR_MCP_ACCESS_TOKEN_HERE"
      }
    }
  }
}
```

3. **Save** and **restart Cursor** (or use “Reload MCP servers”).
4. In **Settings → MCP**, confirm **n8n-mcp** is green and tools are listed.

If connection fails:

- Token expired or revoked → generate a new MCP token in n8n.
- Workflow not enabled for MCP → enable it in n8n MCP settings.
- Wrong URL → must be `/mcp-server/http` on your cloud hostname.

---

## 3. Security (important)

- Put `mcp.json` only on your machine (`~/.cursor/mcp.json`), **not** in the git repo.
- If a token was pasted in chat, email, or a ticket → **revoke it in n8n** and create a new one.
- Do not add MCP Bearer tokens to GitHub Actions secrets unless you intend agents in CI to call n8n.

---

## 4. What MCP does vs Git CI/CD

| Goal | Free plan approach |
|------|---------------------|
| Run / test a workflow from Cursor | MCP tools (if n8n exposes them for enabled workflows) |
| Update workflow after `git push` | **Manual:** n8n → Import `ShopifyProductAdd.V2.json` from `main` |
| Automated deploy on every merge | Needs **paid** n8n API or a **custom** MCP workflow that accepts JSON (advanced) |

**Recommended loop without API:**

```text
git pull main  →  n8n Import ShopifyProductAdd.V2.json (Replace)
              →  Cursor + MCP to execute or debug runs
```

Repo CI (`.github/workflows/ci.yml`) still runs **tests** on GitHub; the **deploy-n8n** job stays skipped until you add API secrets on a plan that supports them.

---

## 5. Optional: per-workflow MCP (advanced)

Instead of instance MCP, you can add an **MCP Server Trigger** node to one workflow and connect **Tool** nodes. That exposes only that workflow’s tools at a **workflow-specific** URL. Use **production** URL after the workflow is **Active**. Instance MCP is simpler when you want several workflows from one Cursor connection.

---

## 6. Checklist

- [ ] MCP enabled in n8n + workflows selected  
- [ ] Fresh MCP access token in `~/.cursor/mcp.json` only  
- [ ] Cursor shows **n8n-mcp** connected  
- [ ] Latest `ShopifyProductAdd.V2.json` imported after each `main` merge  
- [ ] Credentials still named: `Google Sheets account`, `Shopify account`, `Browserless API`, etc.
