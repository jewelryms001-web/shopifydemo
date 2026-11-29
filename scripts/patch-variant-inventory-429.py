#!/usr/bin/env python3
"""Slow inventory connect/set loop — Shopify REST ~2 calls/sec on connect.json."""
from __future__ import annotations

import json
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKFLOWS = [
    ROOT / "ShopifyProductAdd.V2.json",
    ROOT / "PortalShopiProAddV5.10.7.json",
]

HAS = "Has variant stock"
CONNECT = "Connect variant inventory"
SET = "Set Shopify variant stock"
WAIT_LOOP = "Wait variant stock pace"
WAIT_CONNECT = "Wait before connect inventory"


def new_id() -> str:
    return str(uuid.uuid4())


def patch(path: Path) -> None:
    data = json.loads(path.read_text(encoding="utf-8"))
    nodes = data["nodes"]
    conn = data["connections"]
    names = {n.get("name") for n in nodes}

    connect = next(n for n in nodes if n.get("name") == CONNECT)
    wait_loop = next(n for n in nodes if n.get("name") == WAIT_LOOP)
    wait_loop.setdefault("parameters", {})["amount"] = 0.75

    opts = connect.setdefault("parameters", {}).setdefault("options", {})
    opts["retry"] = {"maxTries": 6, "waitBetweenTries": 5000}

    if WAIT_CONNECT not in names:
        pos = connect.get("position", [40, -120])
        wait_conn = {
            "parameters": {"amount": 0.55, "unit": "seconds"},
            "type": "n8n-nodes-base.wait",
            "typeVersion": 1.1,
            "position": [pos[0] - 120, pos[1]],
            "id": new_id(),
            "name": WAIT_CONNECT,
            "webhookId": new_id(),
        }
        nodes.append(wait_conn)
        conn[HAS] = {
            "main": [
                [{"node": WAIT_CONNECT, "type": "main", "index": 0}],
                conn.get(HAS, {}).get("main", [[], []])[1]
                if len(conn.get(HAS, {}).get("main", [])) > 1
                else [{"node": WAIT_LOOP, "type": "main", "index": 0}],
            ]
        }
        conn[WAIT_CONNECT] = {"main": [[{"node": CONNECT, "type": "main", "index": 0}]]}
    else:
        wc = next(n for n in nodes if n.get("name") == WAIT_CONNECT)
        wc.setdefault("parameters", {})["amount"] = 0.55

    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Patched inventory 429 pacing: {path.name}")


def main() -> None:
    for p in WORKFLOWS:
        if p.is_file():
            patch(p)


if __name__ == "__main__":
    main()