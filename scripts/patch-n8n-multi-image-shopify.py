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

SHOPIFY_UPLOAD_JSON_BODY = (
    "={{ $json.upload_via_src "
    "? { image: { src: $json.image_src } } "
    ": { image: { attachment: $json.attachment, filename: $json.filename } } }}"
)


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
    "Shopify image result": {
        "script": "n8n-shopify-image-result.js",
        "mode": "runOnceForAllItems",
    },
}


def node_by_name(nodes, name: str):
    return next((n for n in nodes if n.get("name") == name), None)


def patch_workflow(path: Path) -> None:
    data = json.loads(path.read_text(encoding="utf-8"))
    nodes = data["nodes"]
    upload = node_by_name(nodes, "Upload image to Shopify")
    if upload:
        upload.setdefault("parameters", {})
        upload["parameters"]["jsonBody"] = SHOPIFY_UPLOAD_JSON_BODY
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
