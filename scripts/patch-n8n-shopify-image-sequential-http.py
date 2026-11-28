#!/usr/bin/env python3
"""HTTP Upload image to Shopify + Split In Batches (n8n Cloud Code cannot use OAuth helpers)."""
from __future__ import annotations

import json
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS = ROOT / "scripts"
WORKFLOWS = [
    ROOT / "ShopifyProductAdd.V2.json",
    ROOT / "PortalShopiProAddV5.10.7.json",
]

BATCH_NAME = "Batch Shopify images"
WAIT_NAME = "Wait after Shopify image"
UPLOAD_NAME = "Upload image to Shopify"
REMEMBER_NAME = "Remember Shopify image upload"
DOWNLOAD_NAME = "Download ImgBB for Shopify"
RESULT_NAME = "Shopify image result"


def node_by_name(nodes, name: str):
    return next((n for n in nodes if n.get("name") == name), None)


def new_id() -> str:
    return str(uuid.uuid4())


def ensure_batch_and_wait(nodes) -> None:
    upload = node_by_name(nodes, UPLOAD_NAME)
    pos = upload.get("position", [90, -120]) if upload else [90, -120]
    batch_pos = [pos[0] - 120, pos[1]]
    wait_pos = [pos[0] + 90, pos[1]]

    if not node_by_name(nodes, BATCH_NAME):
        nodes.append(
            {
                "parameters": {"batchSize": 1, "options": {}},
                "type": "n8n-nodes-base.splitInBatches",
                "typeVersion": 3,
                "position": batch_pos,
                "id": new_id(),
                "name": BATCH_NAME,
            }
        )

    if not node_by_name(nodes, WAIT_NAME):
        nodes.append(
            {
                "parameters": {"amount": 2.5},
                "type": "n8n-nodes-base.wait",
                "typeVersion": 1.1,
                "position": wait_pos,
                "id": new_id(),
                "name": WAIT_NAME,
                "webhookId": new_id(),
            }
        )


def restore_upload_http_node(nodes) -> None:
    upload = node_by_name(nodes, UPLOAD_NAME)
    if not upload:
        raise SystemExit(f"Missing node {UPLOAD_NAME}")
    pos = upload.get("position", [90, -120])
    nid = upload.get("id", new_id())
    creds = upload.get("credentials") or {"shopifyOAuth2Api": {"name": "Shopify account"}}
    upload.clear()
    upload.update(
        {
            "parameters": {
                "method": "POST",
                "url": "=https://0kaz4e-ru.myshopify.com/admin/api/2026-10/products/{{ $json.product_id }}/images.json",
                "authentication": "predefinedCredentialType",
                "nodeCredentialType": "shopifyOAuth2Api",
                "sendBody": True,
                "specifyBody": "json",
                "jsonBody": "={{ { image: $json.shopify_image_payload } }}",
                "options": {},
            },
            "type": "n8n-nodes-base.httpRequest",
            "typeVersion": 4.5,
            "position": pos,
            "id": nid,
            "name": UPLOAD_NAME,
            "credentials": creds,
            "retryOnFail": True,
            "maxTries": 5,
            "waitBetweenTries": 3000,
        }
    )


def ensure_remember(nodes) -> None:
    upload = node_by_name(nodes, UPLOAD_NAME)
    pos = upload.get("position", [90, -120]) if upload else [90, -120]
    js = (SCRIPTS / "n8n-remember-shopify-image-upload.js").read_text(encoding="utf-8")
    existing = node_by_name(nodes, REMEMBER_NAME)
    spec = {
        "parameters": {"jsCode": js, "mode": "runOnceForEachItem"},
        "type": "n8n-nodes-base.code",
        "typeVersion": 2,
        "position": [pos[0] + 200, pos[1]],
        "id": existing.get("id") if existing else new_id(),
        "name": REMEMBER_NAME,
    }
    if existing:
        existing.clear()
        existing.update(spec)
    else:
        nodes.append(spec)


def rewire(conn: dict) -> None:
    # n8n Split In Batches v3: output 0 = done, output 1 = loop.
    conn["List product images for Shopify"] = {
        "main": [[{"node": BATCH_NAME, "type": "main", "index": 0}]]
    }
    conn[BATCH_NAME] = {
        "main": [
            [{"node": RESULT_NAME, "type": "main", "index": 0}],
            [{"node": DOWNLOAD_NAME, "type": "main", "index": 0}],
        ]
    }
    conn[UPLOAD_NAME] = {"main": [[{"node": REMEMBER_NAME, "type": "main", "index": 0}]]}
    conn[REMEMBER_NAME] = {"main": [[{"node": WAIT_NAME, "type": "main", "index": 0}]]}
    conn[WAIT_NAME] = {"main": [[{"node": BATCH_NAME, "type": "main", "index": 0}]]}


def patch_workflow(path: Path) -> None:
    data = json.loads(path.read_text(encoding="utf-8"))
    ensure_batch_and_wait(data["nodes"])
    restore_upload_http_node(data["nodes"])
    ensure_remember(data["nodes"])
    rewire(data.setdefault("connections", {}))
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"OK: {path.name}")


def main() -> None:
    for wf in WORKFLOWS:
        if wf.is_file():
            patch_workflow(wf)
        else:
            print(f"SKIP: {wf}")


if __name__ == "__main__":
    main()
