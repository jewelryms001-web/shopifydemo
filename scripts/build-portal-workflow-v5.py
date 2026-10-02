#!/usr/bin/env python3
"""Build PortalShopiProAddV5.10.7.json from ShopifyProductAdd.V2.json + portal webhook branch."""
from __future__ import annotations

import json
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "ShopifyProductAdd.V2.json"
OUT = ROOT / "PortalShopiProAddV5.10.7.json"

PORTAL_INTAKE_JS = r"""
const item = $input.first().json;
const body = item.body && typeof item.body === 'object' ? item.body : item;
const headers = item.headers || {};

const secret = String(
  headers['x-portal-secret'] || headers['X-Portal-Secret'] || body.portal_secret || '',
).trim();

// n8n Cloud / n8n 2.x: $env is blocked in Code nodes ("access to env vars denied").
// Use n8n Settings → Variables → PORTAL_WEBHOOK_SECRET, or paste secret in PORTAL_SECRET_INLINE.
const PORTAL_SECRET_INLINE = '';
let expected = PORTAL_SECRET_INLINE.trim();
if (!expected) {
  try {
    expected = String($vars.PORTAL_WEBHOOK_SECRET || '').trim();
  } catch {
    expected = '';
  }
}
if (expected && secret !== expected) {
  throw new Error('Invalid X-Portal-Secret');
}

const productUrl = String(body.product_url || body.productUrl || '').trim();
const jobId = String(body.job_id || body.jobId || '').trim();
if (!productUrl.startsWith('http')) {
  throw new Error('Webhook body must include product_url (https://...)');
}

return [{
  json: {
    product_url: productUrl,
    job_id: jobId,
    source: 'portal',
    _portal_trigger: true,
  },
}];
""".strip()

PORTAL_BATCH_PREFIX = r"""
/** Portal branch: pick one sheet row by URL from Vercel webhook (Portal webhook intake). */
let portalUrl = '';
try {
  portalUrl = String($('Portal webhook intake').first().json.product_url || '').trim();
} catch {
  portalUrl = '';
}

function stripSlash(href) {
  const s = String(href || '');
  return s.endsWith('/') ? s.slice(0, -1) : s;
}

function stripWww(host) {
  const h = String(host || '').toLowerCase();
  return h.startsWith('www.') ? h.slice(4) : h;
}

function normUrl(u) {
  const s = String(u || '').trim();
  if (!s) return '';
  try {
    const x = new URL(s);
    x.hash = '';
    return stripSlash(x.href);
  } catch {
    return stripSlash(s);
  }
}

const GAP_HOSTS = ['gap.com', 'oldnavy.com', 'bananarepublic.com', 'athleta.com'];

function gapPid(u) {
  try {
    const x = new URL(String(u || '').trim());
    const host = stripWww(x.hostname);
    const ok = GAP_HOSTS.some((d) => host === d || host.endsWith('.' + d));
    if (!ok) return '';
    return new URLSearchParams(x.search).get('pid') || '';
  } catch {
    return '';
  }
}

/** Same rules as portal findSheetRowByUrl / productUrlsMatch. No regex — n8n breaks on `$` inside /.../. */
function urlsMatch(a, b) {
  const na = normUrl(a);
  const nb = normUrl(b);
  if (na && nb && na === nb) return true;
  const pa = gapPid(a);
  const pb = gapPid(b);
  if (pa && pb && pa === pb) return true;
  try {
    const ua = new URL(na || String(a || '').trim());
    const ub = new URL(nb || String(b || '').trim());
    ua.hash = '';
    ub.hash = '';
    ua.search = '';
    ub.search = '';
    return stripSlash(ua.href) === stripSlash(ub.href);
  } catch {
    return false;
  }
}

if (portalUrl) {
  const want = normUrl(portalUrl);
  const rows = $input.all().map((i) => i.json).filter((r) => r && typeof r === 'object');
  let match = null;
  for (const r of rows) {
    const u = String(r['Product URL'] || '').trim();
    if (!u || u === 'Product URL') continue;
    if (urlsMatch(u, portalUrl)) {
      match = r;
      break;
    }
  }
  const jobId = $('Portal webhook intake').first().json.job_id || '';
  if (!match) {
    return [{
      json: {
        _workflow_status: 'portal_row_not_found',
        _message:
          `Portal job could not find a sheet row for this URL (normalized: ${want}). ` +
          'Confirm n8n reads the same spreadsheet/tab as the portal and Product URL column matches. ' +
          'Re-run from the Product tab after the sheet row exists.',
        source_product_url: portalUrl,
        'Product URL': portalUrl,
        _portal_job_id: jobId,
        _portal_source: true,
      },
    }];
  }
  return [{
    json: {
      ...match,
      _portal_job_id: jobId,
      _portal_source: true,
      _batch_go_only: false,
    },
  }];
}

"""


def new_id() -> str:
    return str(uuid.uuid4())


def main() -> None:
    data = json.loads(SRC.read_text(encoding="utf-8"))
    data["name"] = "PortalShopiProAddV5.10.7"
    data.setdefault("meta", {})["instanceId"] = "portal-shopify-product-add-v5-10-7"
    data["active"] = False

    sticky = {
        "parameters": {
            "content": "## Portal (Vercel)\n\n**POST** `/webhook/portal-product` with JSON:\n`{ \"job_id\": \"…\", \"product_url\": \"https://…\" }`\n\nOptional header: `X-Portal-Secret` (n8n **Variables** `PORTAL_WEBHOOK_SECRET` — do not use `$env` in Code nodes on n8n Cloud).\n\nFlow: Webhook → intake → read sheet → **pick row by URL** → same pipeline as sheet trigger.\n\nProduction URL → Vercel `N8N_WEBHOOK_URL`."
        },
        "type": "n8n-nodes-base.stickyNote",
        "typeVersion": 1,
        "position": [-1800, -480],
        "id": new_id(),
        "name": "Portal Webhook Setup",
    }

    webhook = {
        "parameters": {
            "httpMethod": "POST",
            "path": "portal-product",
            "responseMode": "onReceived",
            "options": {},
        },
        "type": "n8n-nodes-base.webhook",
        "typeVersion": 2,
        "position": [-1800, -320],
        "id": new_id(),
        "name": "Portal Webhook",
        "webhookId": "portal-product-shopify-add-v5107",
    }

    intake = {
        "parameters": {"jsCode": PORTAL_INTAKE_JS},
        "type": "n8n-nodes-base.code",
        "typeVersion": 2,
        "position": [-1620, -320],
        "id": new_id(),
        "name": "Portal webhook intake",
    }

    data["nodes"].extend([sticky, webhook, intake])

    # Patch Batch route rows to honor portal URL
    for node in data["nodes"]:
        if node.get("name") == "Batch route rows":
            old = node["parameters"]["jsCode"]
            if "Portal webhook intake" not in old:
                node["parameters"]["jsCode"] = PORTAL_BATCH_PREFIX + "\n" + old
            break

    conn = data.setdefault("connections", {})
    conn["Portal Webhook"] = {"main": [[{"node": "Portal webhook intake", "type": "main", "index": 0}]]}
    conn["Portal webhook intake"] = {
        "main": [[{"node": "Read Master sheet rows", "type": "main", "index": 0}]]
    }

    OUT.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Wrote {OUT} ({OUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
