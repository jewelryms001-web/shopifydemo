#!/usr/bin/env python3
"""Process variant stock PUTs one at a time to avoid Shopify REST 429 (4 req/s)."""
from __future__ import annotations

import json
import uuid
from pathlib import Path

import sys

_SCRIPTS = Path(__file__).resolve().parent
if str(_SCRIPTS) not in sys.path:
    sys.path.insert(0, str(_SCRIPTS))
from workflow_json_io import write_workflow

ROOT = Path(__file__).resolve().parent.parent
WORKFLOWS = [
    ROOT / "ShopifyProductAdd.V2.json",
    ROOT / "PortalShopiProAddV5.10.7.json",
]

BATCH_NAME = "Batch variant stock"
WAIT_NAME = "Wait variant stock pace"
STOCK_HTTP = "Set Shopify variant stock"
PREPARE = "Prepare variant stock updates"
HAS = "Has variant stock"
PLAN = "Plan Shopify collection"


def uid() -> str:
    return str(uuid.uuid4())


def patch_workflow(path: Path) -> None:
    data = json.loads(path.read_text())
    names = {n.get("name") for n in data["nodes"]}
    if BATCH_NAME in names:
        print(f"Already patched: {path.name}")
        return

    stock_node = next(n for n in data["nodes"] if n.get("name") == STOCK_HTTP)
    pos = stock_node.get("position", [120, -120])

    batch_node = {
        "parameters": {"batchSize": 1, "options": {}},
        "type": "n8n-nodes-base.splitInBatches",
        "typeVersion": 3,
        "position": [pos[0] - 40, pos[1]],
        "id": uid(),
        "name": BATCH_NAME,
    }
    wait_node = {
        "parameters": {"amount": 0.35, "unit": "seconds"},
        "type": "n8n-nodes-base.wait",
        "typeVersion": 1.1,
        "position": [pos[0] + 40, pos[1]],
        "id": uid(),
        "name": WAIT_NAME,
        "webhookId": uid(),
    }
    data["nodes"].extend([batch_node, wait_node])

    opts = stock_node.setdefault("parameters", {}).setdefault("options", {})
    opts["retry"] = {"maxTries": 5, "waitBetweenTries": 3000}

    conn = data["connections"]

    # Prepare → batch (was Prepare → Has)
    conn[PREPARE] = {"main": [[{"node": BATCH_NAME, "type": "main", "index": 0}]]}

    # SplitInBatches v3: output 0 = done, output 1 = loop.
    conn[BATCH_NAME] = {
        "main": [
            [{"node": PLAN, "type": "main", "index": 0}],
            [{"node": HAS, "type": "main", "index": 0}],
        ]
    }

    # True branch: HTTP → wait → batch (next item)
    conn[HAS] = {
        "main": [
            [{"node": STOCK_HTTP, "type": "main", "index": 0}],
            [{"node": PLAN, "type": "main", "index": 0}],
        ]
    }
    conn[STOCK_HTTP] = {"main": [[{"node": WAIT_NAME, "type": "main", "index": 0}]]}
    conn[WAIT_NAME] = {"main": [[{"node": BATCH_NAME, "type": "main", "index": 0}]]}

    write_workflow(path, data)
    print(f"Patched variant stock rate limit into {path.name}")


def main() -> None:
    for path in WORKFLOWS:
        if path.is_file():
            patch_workflow(path)


if __name__ == "__main__":
    main()
