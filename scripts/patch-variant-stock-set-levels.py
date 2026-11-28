#!/usr/bin/env python3
"""Set Shopify available stock at the shop location.

API 2026-10 ignores variant.inventory_quantity. Use inventory_levels/set.
SplitInBatches v3: output 0 is done, output 1 is loop — the stock loop was reversed,
so the set call never ran and Available stayed 0.
"""
from __future__ import annotations

import json
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKFLOWS = [
    ROOT / "ShopifyProductAdd.V2.json",
    ROOT / "PortalShopiProAddV5.10.7.json",
]
PREPARE_JS = (ROOT / "scripts" / "n8n-prepare-variant-stock.js").read_text(encoding="utf-8")

GET_LOC = "Get Shopify location"
CONNECT = "Connect variant inventory"
PREPARE = "Prepare variant stock updates"
BATCH = "Batch variant stock"
HAS = "Has variant stock"
SET = "Set Shopify variant stock"
WAIT = "Wait variant stock pace"
PLAN = "Plan Shopify collection"


def new_id() -> str:
    return str(uuid.uuid4())


def node_by_name(nodes, name):
    return next((n for n in nodes if n.get("name") == name), None)


def shop_origin(stock: dict) -> str:
    url = str(stock.get("parameters", {}).get("url") or "")
    marker = "/admin/api/"
    if marker in url:
        return url.split(marker)[0].lstrip("=")
    return "https://0kaz4e-ru.myshopify.com"


def ensure_http(nodes, name, stock, spec_params, position):
    cred = stock.get("credentials") or {
        "shopifyOAuth2Api": {"name": "Shopify account"}
    }
    existing = node_by_name(nodes, name)
    spec = {
        "parameters": spec_params,
        "type": "n8n-nodes-base.httpRequest",
        "typeVersion": 4.5,
        "position": existing.get("position") if existing else position,
        "id": existing.get("id") if existing else new_id(),
        "name": name,
        "credentials": cred,
    }
    if existing:
        existing.clear()
        existing.update(spec)
    else:
        nodes.append(spec)


def rewire(conn, src, dst, branch=0):
    conn.setdefault(src, {"main": []})
    while len(conn[src]["main"]) <= branch:
        conn[src]["main"].append([])
    conn[src]["main"][branch] = [{"node": dst, "type": "main", "index": 0}]


def patch_workflow(path: Path) -> None:
    data = json.loads(path.read_text(encoding="utf-8"))
    nodes = data["nodes"]
    conn = data["connections"]
    stock = node_by_name(nodes, SET)
    if not stock:
        raise SystemExit(f"{path.name}: missing {SET}")
    origin = shop_origin(stock)
    pos = stock.get("position") or [120, -120]

    ensure_http(
        nodes,
        GET_LOC,
        stock,
        {
            "method": "GET",
            "url": f"{origin}/admin/api/2026-10/inventory_levels.json",
            "authentication": "predefinedCredentialType",
            "nodeCredentialType": "shopifyOAuth2Api",
            "sendQuery": True,
            "queryParameters": {
                "parameters": [
                    {
                        "name": "inventory_item_ids",
                        "value": "={{ $('Create a product').item.json.variants[0].inventory_item_id }}",
                    }
                ]
            },
            "options": {"retry": {"maxTries": 3, "waitBetweenTries": 2000}},
        },
        [pos[0] - 520, pos[1]],
    )
    ensure_http(
        nodes,
        CONNECT,
        stock,
        {
            "method": "POST",
            "url": f"{origin}/admin/api/2026-10/inventory_levels/connect.json",
            "authentication": "predefinedCredentialType",
            "nodeCredentialType": "shopifyOAuth2Api",
            "sendBody": True,
            "specifyBody": "json",
            "jsonBody": "={{ { location_id: $json.location_id, inventory_item_id: $json.inventory_item_id } }}",
            "options": {"retry": {"maxTries": 4, "waitBetweenTries": 2000}},
        },
        [pos[0] - 80, pos[1]],
    )

    prep = node_by_name(nodes, PREPARE)
    if not prep:
        raise SystemExit(f"{path.name}: missing {PREPARE}")
    prep.setdefault("parameters", {})["jsCode"] = PREPARE_JS
    prep["parameters"]["mode"] = "runOnceForAllItems"

    stock_params = stock.setdefault("parameters", {})
    stock_params["method"] = "POST"
    stock_params["url"] = f"{origin}/admin/api/2026-10/inventory_levels/set.json"
    stock_params["authentication"] = "predefinedCredentialType"
    stock_params["nodeCredentialType"] = "shopifyOAuth2Api"
    stock_params["sendBody"] = True
    stock_params["specifyBody"] = "json"
    # Connect's HTTP response replaces json, so read the prepare item (location + qty).
    stock_params["jsonBody"] = (
        "={{ { location_id: $('Prepare variant stock updates').item.json.location_id, "
        "inventory_item_id: $('Prepare variant stock updates').item.json.inventory_item_id, "
        "available: $('Prepare variant stock updates').item.json.inventory_quantity } }}"
    )
    stock_params.setdefault("options", {})["retry"] = {"maxTries": 5, "waitBetweenTries": 3000}

    # GraphQL enrich (or the skip branch) → one location lookup → prepare.
    rewire(conn, "Parse GraphQL enrich result", GET_LOC, 0)
    rewire(conn, "Needs GraphQL enrich?", GET_LOC, 1)
    rewire(conn, GET_LOC, PREPARE, 0)
    rewire(conn, PREPARE, BATCH, 0)
    # v3: output 0 = done, output 1 = loop.
    rewire(conn, BATCH, PLAN, 0)
    rewire(conn, BATCH, HAS, 1)
    rewire(conn, HAS, CONNECT, 0)
    rewire(conn, HAS, WAIT, 1)
    rewire(conn, CONNECT, SET, 0)
    rewire(conn, SET, WAIT, 0)
    rewire(conn, WAIT, BATCH, 0)

    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"OK {path.name} location stock via {origin}")


def main() -> None:
    for path in WORKFLOWS:
        if path.is_file():
            patch_workflow(path)


if __name__ == "__main__":
    main()
