#!/usr/bin/env python3
"""Fix gateway mannequin Shopify uploads + portal stuck processing (early draft URL on sheet)."""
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

CODE_NODES = {
    "List product images for Shopify": ("n8n-list-product-images-for-shopify.js", "runOnceForAllItems"),
    "Download ImgBB for Shopify": ("n8n-fetch-product-image-binary.js", "runOnceForEachItem"),
    "Resolve product image": ("n8n-resolve-product-image.js", "runOnceForAllItems"),
    "Pack gateway mannequin views": ("n8n-pack-gateway-mannequin-views.js", "runOnceForAllItems"),
}

PRODUCT_URL = (
    "={{ $('Validate sheet row').first().json['Product URL'] || "
    "$('Validate sheet row').first().json.source_product_url || "
    "$('Google Sheets Trigger').first().json['Product URL'] }}"
)
SKU = "={{ $('Active product row').first().json.validated_sku }}"

RESOLVE = "$('Resolve product image').item.json"
FRONT_URL = f"={{{{ {RESOLVE}.frontUrl || {RESOLVE}.data.image.url || {RESOLVE}.data.url || {RESOLVE}.data.display_url || '' }}}}"
BACK_URL = f"={{{{ {RESOLVE}.backUrl || {RESOLVE}.sideUrl || '' }}}}"
MATERIAL_URL = f"={{{{ {RESOLVE}.materialUrl || '' }}}}"
IMAGE_VIEWS_STATUS = (
    f"={{{{ {RESOLVE}.image_views_status || "
    f"({RESOLVE}.gateway_mannequin_views ? 'READY' : 'PHOTOROOM_FRONT') }}}}"
)

EARLY_SHEET_NAME = "Update sheet Shopify draft URL"


def node_by_name(nodes, name: str):
    return next((n for n in nodes if n.get("name") == name), None)


def sheet_update_template() -> dict:
    return {
        "parameters": {
            "operation": "update",
            "documentId": {
                "__rl": True,
                "value": "1iV7qRLtQ0hLrDUd6MA8cJCLz36kliDB28C3Y1rvX8JQ",
                "mode": "id",
            },
            "sheetName": {
                "__rl": True,
                "value": "736825037",
                "mode": "id",
            },
            "columns": {
                "mappingMode": "defineBelow",
                "value": {
                    "SKU": SKU,
                    "Product URL": PRODUCT_URL,
                    "URL handle": "={{ $('Create a product').item.json.handle }}",
                    "Shopify Product URL": "=https://8kqexi-2j.myshopify.com/products/{{ $('Create a product').item.json.handle }}",
                    "Status": "LIVE_DRAFT",
                },
                "matchingColumns": ["Product URL"],
                "schema": [
                    {
                        "id": "SKU",
                        "displayName": "SKU",
                        "required": False,
                        "defaultMatch": True,
                        "canBeUsedToMatch": True,
                        "type": "string",
                    }
                ],
            },
            "options": {},
        },
        "type": "n8n-nodes-base.googleSheets",
        "typeVersion": 4.7,
        "position": [120, -240],
        "id": str(uuid.uuid4()),
        "name": EARLY_SHEET_NAME,
        "credentials": {"googleSheetsOAuth2Api": {"name": "Google Sheets account"}},
    }


def patch_sheet_columns(cols: dict) -> None:
    if "Generated Front URL" in cols:
        cols["Generated Front URL"] = FRONT_URL
    if "Generated Back URL" not in cols and "Generated Front URL" in cols:
        cols["Generated Back URL"] = BACK_URL
    elif "Generated Back URL" in cols:
        cols["Generated Back URL"] = BACK_URL
    if "Generated Material URL" not in cols and "Generated Front URL" in cols:
        cols["Generated Material URL"] = MATERIAL_URL
    elif "Generated Material URL" in cols:
        cols["Generated Material URL"] = MATERIAL_URL
    if "Image views status" in cols:
        cols["Image views status"] = IMAGE_VIEWS_STATUS


def patch_workflow(path: Path) -> None:
    data = json.loads(path.read_text(encoding="utf-8"))
    nodes = data["nodes"]

    for node_name, (script_name, mode) in CODE_NODES.items():
        node = node_by_name(nodes, node_name)
        if not node:
            print(f"WARN {path.name}: missing {node_name}")
            continue
        js = (SCRIPTS / script_name).read_text(encoding="utf-8")
        node.setdefault("parameters", {})
        node["parameters"]["jsCode"] = js
        node["parameters"]["mode"] = mode

    if not node_by_name(nodes, EARLY_SHEET_NAME):
        nodes.append(sheet_update_template())

    for node in nodes:
        if node.get("type") != "n8n-nodes-base.googleSheets":
            continue
        params = node.get("parameters", {})
        if params.get("operation") != "update":
            continue
        cols = params.get("columns", {}).get("value", {})
        if "Shopify Product URL" in cols or "Generated Front URL" in cols:
            patch_sheet_columns(cols)

    conn = data.setdefault("connections", {})
    create_out = conn.get("Create a product", {}).get("main", [[]])[0]
    targets = {e["node"] for e in create_out}
    if EARLY_SHEET_NAME not in targets:
        create_out.append({"node": EARLY_SHEET_NAME, "type": "main", "index": 0})
        conn["Create a product"] = {"main": [create_out]}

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
