#!/usr/bin/env python3
"""
Analyze image via binary download — fixes Wix/static URLs with commas in the path.

n8n OpenAI 'Image URL(s)' splits on commas; URLs like
.../fit/w_500,h_500,q_90/file.webp break with 'Bad request'.

Also: do not send Accept: image/avif — Mango CDN returns AVIF and OpenAI
vision only allows jpeg/png/gif/webp ('invalid image' Bad request).
"""
import json
import uuid
from pathlib import Path

import sys

_SCRIPTS = Path(__file__).resolve().parent
if str(_SCRIPTS) not in sys.path:
    sys.path.insert(0, str(_SCRIPTS))
from workflow_json_io import write_workflow

ROOT = Path(__file__).resolve().parent.parent
WORKFLOW = ROOT / "ShopifyProductAdd.V2.json"

IMAGE_URL_EXPR = (
    "={{ (() => { "
    "const row = $('Active product row').first().json; "
    "let u = String(row['Product image URL'] || row.validated_image_url || '').trim(); "
    "u = u.replace(/&amp;/g, '&'); "
    "if (!u || /\\.html(\\?|$|#)/i.test(u)) { "
    "const src = row['Product URL'] || row.source_product_url || 'this product'; "
    "throw new Error('No product image URL for ' + src); "
    "} "
    "return u; "
    "})() }}"
)

DOWNLOAD_NODE = {
    "parameters": {
        "url": IMAGE_URL_EXPR,
        "options": {
            "response": {
                "response": {
                    "responseFormat": "file",
                }
            },
            "timeout": 120000,
        },
        "sendHeaders": True,
        "headerParameters": {
            "parameters": [
                {
                    "name": "User-Agent",
                    "value": "Mozilla/5.0 (compatible; ShopifyProductAdd/2.0)",
                },
                {
                    "name": "Accept",
                    "value": "image/jpeg,image/png,image/webp,image/gif",
                },
            ]
        },
    },
    "type": "n8n-nodes-base.httpRequest",
    "typeVersion": 4.5,
    "position": [-1170, 0],
    "id": "a1b2c3d4-analyze-dl-0001",
    "name": "Download image for vision",
}


def main():
    data = json.loads(WORKFLOW.read_text())
    names = {n["name"] for n in data["nodes"]}

    if "Download image for vision" not in names:
        node = {**DOWNLOAD_NODE, "id": str(uuid.uuid4())}
        data["nodes"].append(node)

    for node in data["nodes"]:
        if node.get("name") != "Analyze image":
            continue
        p = node["parameters"]
        p["inputType"] = "base64"
        p["binaryPropertyName"] = "data"
        p.pop("imageUrls", None)
        opts = p.get("options") or {}
        opts["simplify"] = True
        opts["detail"] = "low"
        p["options"] = opts

    conns = data["connections"]
    conns["Download image for vision"] = {
        "main": [[{"node": "Analyze image", "type": "main", "index": 0}]]
    }
    if "Reuse Photoroom output?" in conns:
        conns["Reuse Photoroom output?"]["main"][1] = [
            {"node": "Download image for vision", "type": "main", "index": 0}
        ]

    sticky = next((n for n in data["nodes"] if n.get("name") == "Sheet Input Data"), None)
    if sticky and "comma" not in sticky["parameters"].get("content", "").lower():
        sticky["parameters"]["content"] += (
            "\n\n**Analyze image:** Product image is downloaded first (binary). "
            "Required for Wix URLs with commas in the path (`w_500,h_500`). "
            "Download uses JPEG-first Accept (not AVIF) for Mango/OpenAI."
        )

    write_workflow(WORKFLOW, data)
    print("Patched Analyze image → binary via Download image for vision")


if __name__ == "__main__":
    main()
