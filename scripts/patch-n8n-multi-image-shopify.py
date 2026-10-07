#!/usr/bin/env python3
"""Inject multi-image Shopify scripts and set Code node execution modes."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS = ROOT / "scripts"
WORKFLOWS = [
    ROOT / "ShopifyProductAdd.V2.json",
    ROOT / "PortalShopiProAddV5.10.7.json",
]

UPLOAD_JS = (SCRIPTS / "n8n-upload-shopify-product-images.js").read_text(encoding="utf-8")

NODES = {
    "List product images for Shopify": {
        "script": "n8n-list-product-images-for-shopify.js",
        "mode": "runOnceForAllItems",
    },
    "Download ImgBB for Shopify": {
        "script": "n8n-fetch-product-image-binary.js",
        "mode": "runOnceForEachItem",
    },
    "Prepare Shopify image upload": {
        "script": "n8n-prepare-shopify-image-upload.js",
        "mode": "runOnceForEachItem",
    },
    "Upload image to Shopify": {
        "script": "n8n-upload-shopify-product-images.js",
        "mode": "runOnceForAllItems",
    },
    "Shopify image result": {
        "script": "n8n-shopify-image-result.js",
        "mode": "runOnceForAllItems",
    },
}


def node_by_name(nodes, name: str):
    return next((n for n in nodes if n.get("name") == name), None)


def patch_upload_node(nodes) -> None:
    upload = node_by_name(nodes, "Upload image to Shopify")
    if not upload:
        return
    creds = upload.get("credentials") or {"shopifyOAuth2Api": {"name": "Shopify account"}}
    pos = upload.get("position", [90, -120])
    nid = upload.get("id", upload.get("id"))
    upload.clear()
    upload.update(
        {
            "parameters": {"jsCode": UPLOAD_JS, "mode": "runOnceForAllItems"},
            "type": "n8n-nodes-base.code",
            "typeVersion": 2,
            "position": pos,
            "id": nid or upload.get("id"),
            "name": "Upload image to Shopify",
            "credentials": creds,
        }
    )


def patch_workflow(path: Path) -> None:
    data = json.loads(path.read_text(encoding="utf-8"))
    nodes = data["nodes"]
    patch_upload_node(nodes)
    for node_name, spec in NODES.items():
        node = node_by_name(nodes, node_name)
        if not node:
            print(f"WARN: {path.name}: missing node {node_name!r}")
            continue
        js = (SCRIPTS / spec["script"]).read_text(encoding="utf-8")
        node.setdefault("parameters", {})
        node["parameters"]["jsCode"] = js
        node["parameters"]["mode"] = spec["mode"]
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
