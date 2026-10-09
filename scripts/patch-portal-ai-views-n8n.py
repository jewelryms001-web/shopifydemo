#!/usr/bin/env python3
"""Insert portal 3-view AI generation after Analyze image; optional Shopify extra uploads."""
from __future__ import annotations

import json
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKFLOW = ROOT / "ShopifyProductAdd.V2.json"

PORTAL_HTTP = {
    "parameters": {
        "method": "POST",
        "url": "={{ ($vars.PORTAL_PUBLIC_URL || 'https://YOUR-PORTAL.onrender.com').replace(/\\/$/, '') + '/api/internal/generate-product-views' }}",
        "sendHeaders": True,
        "headerParameters": {
            "parameters": [
                {
                    "name": "Content-Type",
                    "value": "application/json",
                },
                {
                    "name": "X-Portal-Secret",
                    "value": "={{ $vars.PORTAL_WEBHOOK_SECRET || '' }}",
                },
            ]
        },
        "sendBody": True,
        "specifyBody": "json",
        "jsonBody": "={{ JSON.stringify({ product_url: $('Active product row').first().json['Product URL'] || $('Active product row').first().json.source_product_url, force: false }) }}",
        "options": {"timeout": 300000},
    },
    "type": "n8n-nodes-base.httpRequest",
    "typeVersion": 4.5,
    "position": [-900, 40],
    "id": "a1b2c3d4-e5f6-7890-abcd-portal-ai-gen01",
    "name": "Portal generate AI views",
}

PORTAL_IF = {
    "parameters": {
        "conditions": {
            "options": {
                "caseSensitive": True,
                "leftValue": "",
                "typeValidation": "loose",
                "version": 3,
            },
            "conditions": [
                {
                    "id": "portal-ai-skip",
                    "leftValue": "={{ $json.skipPhotoroom === true || $json.skip_photoroom === true }}",
                    "rightValue": True,
                    "operator": {
                        "type": "boolean",
                        "operation": "true",
                        "singleValue": True,
                    },
                }
            ],
            "combinator": "and",
        },
        "looseTypeValidation": True,
        "options": {},
    },
    "type": "n8n-nodes-base.if",
    "typeVersion": 2.3,
    "position": [-720, 40],
    "id": "b2c3d4e5-f6a7-8901-bcde-portal-ai-if01",
    "name": "Portal AI views ready?",
}

PACK_JS = r"""const p = $input.first().json;
const front = String(p.frontUrl || '').trim();
if (!front) {
  throw new Error('Portal AI views: missing frontUrl');
}
return [{
  json: {
    reused_photoroom: true,
    portal_ai_views: true,
    data: {
      image: { url: front },
      url: front,
      display_url: front,
    },
    frontUrl: front,
    backUrl: String(p.backUrl || '').trim(),
    materialUrl: String(p.materialUrl || '').trim(),
    image_views_status: String(p.status || 'READY'),
  },
}];
"""

PACK_NODE = {
    "parameters": {"jsCode": PACK_JS},
    "type": "n8n-nodes-base.code",
    "typeVersion": 2,
    "position": [-540, -20],
    "id": "c3d4e5f6-a7b8-9012-cdef-portal-pack01",
    "name": "Pack portal AI views",
}

def node_by_name(nodes, name):
    return next((n for n in nodes if n.get("name") == name), None)


def ensure_node(nodes, spec):
    existing = node_by_name(nodes, spec["name"])
    if existing:
        existing.update(spec)
        return existing
    nodes.append(spec)
    return spec


def rewire(connections, src, dst, branch=0):
    connections.setdefault(src, {"main": [[]]})
    while len(connections[src]["main"]) <= branch:
        connections[src]["main"].append([])
    connections[src]["main"][branch] = [{"node": dst, "type": "main", "index": 0}]


def main() -> None:
    data = json.loads(WORKFLOW.read_text(encoding="utf-8"))
    nodes = data["nodes"]
    conn = data["connections"]

    ensure_node(nodes, PORTAL_HTTP)
    ensure_node(nodes, PORTAL_IF)
    ensure_node(nodes, PACK_NODE)
    # Analyze image → Portal HTTP (not Photoroom directly)
    rewire(conn, "Analyze image", "Portal generate AI views", 0)
    rewire(conn, "Portal generate AI views", "Portal AI views ready?", 0)
    rewire(conn, "Portal AI views ready?", "Pack portal AI views", 0)
    rewire(conn, "Portal AI views ready?", "Remove background Photoroom", 1)
    rewire(conn, "Pack portal AI views", "Resolve product image", 0)

    resolve = node_by_name(nodes, "Resolve product image")
    if resolve and "Pack portal AI views" not in resolve["parameters"].get("jsCode", ""):
        resolve["parameters"]["jsCode"] = resolve["parameters"]["jsCode"].replace(
            "if (!payload) {\n  const cached = $('Reuse ImgBB image').first().json;",
            "if (!payload) {\n  try {\n    const packed = $('Pack portal AI views').first().json;\n    if (packed?.data?.url) {\n      payload = packed;\n      reused = true;\n    }\n  } catch {}\n}\n\nif (!payload) {\n  const cached = $('Reuse ImgBB image').first().json;",
        )

    sticky = node_by_name(nodes, "Sticky Note")
    if sticky and "Portal generate AI views" not in sticky["parameters"].get("content", ""):
        sticky["parameters"]["content"] += (
            "\n\n**AI 3 views (portal):** After Analyze image, n8n calls "
            "`POST /api/internal/generate-product-views` on the portal (set n8n Variables "
            "`PORTAL_PUBLIC_URL`, `PORTAL_WEBHOOK_SECRET`). Portal uses OpenAI + ImgBB; "
            "skips Photoroom when `skipPhotoroom` is true."
        )

    WORKFLOW.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"OK: patched {WORKFLOW.name} for portal AI views")


if __name__ == "__main__":
    main()
