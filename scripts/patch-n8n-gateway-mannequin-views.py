#!/usr/bin/env python3
"""Gateway mannequin 3-view path in n8n (bypass Portal HTTP). See docs/N8N-GATEWAY-MANNEQUIN-VIEWS.md."""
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

BUILD_JS = (SCRIPTS / "n8n-build-mannequin-view-jobs.js").read_text(encoding="utf-8")
STAMP_JS = (SCRIPTS / "n8n-stamp-view-binary.js").read_text(encoding="utf-8")
MERGE_JS = (SCRIPTS / "n8n-merge-cloudinary-view-meta.js").read_text(encoding="utf-8")
PACK_JS = (SCRIPTS / "n8n-pack-gateway-mannequin-views.js").read_text(encoding="utf-8")
RESOLVE_JS = (SCRIPTS / "n8n-resolve-product-image.js").read_text(encoding="utf-8")


def uid(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:12]}"


ROUTE_NODE = {
    "parameters": {
        "conditions": {
            "options": {
                "caseSensitive": True,
                "leftValue": "",
                "typeValidation": "loose",
                "version": 2,
            },
            "conditions": [
                {
                    "id": "source-photo-material",
                    "leftValue": "={{ $json.use_source_photo ? 'yes' : 'no' }}",
                    "rightValue": "yes",
                    "operator": {
                        "type": "string",
                        "operation": "equals",
                        "name": "filter.operator.equals",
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
    "position": [-810, 40],
    "id": uid("route-material"),
    "name": "Material uses source photo",
}

JOIN_NODE = {
    "parameters": {"mode": "append", "numberInputs": 2},
    "type": "n8n-nodes-base.merge",
    "typeVersion": 3.2,
    "position": [-630, 120],
    "id": uid("join-views"),
    "name": "Join mannequin views",
}

BUILD_NODE = {
    "parameters": {"jsCode": BUILD_JS, "mode": "runOnceForAllItems"},
    "type": "n8n-nodes-base.code",
    "typeVersion": 2,
    "position": [-900, 40],
    "id": uid("build-mannequin"),
    "name": "Build mannequin view jobs",
}

OPENAI_IMAGE_NODE = {
    "parameters": {
        "resource": "image",
        "operation": "edit",
        "modelId": {
            "__rl": True,
            "value": "gpt-image-1-mini",
            "mode": "list",
        },
        "prompt": "={{ $json.prompt }}",
        "images": {"values": [{"binaryPropertyName": "data"}]},
        "n": 1,
        "size": "1024x1024",
        "quality": "low",
        "options": {"inputFidelity": "low", "background": "opaque"},
    },
    "type": "@n8n/n8n-nodes-langchain.openAi",
    "typeVersion": 2.3,
    "position": [-720, 40],
    "id": uid("openai-mannequin"),
    "name": "Generate mannequin view",
    "credentials": {
        "openAiApi": {
            "id": None,
            "name": "",
            "__aiGatewayManaged": True,
        }
    },
}

STAMP_NODE = {
    "parameters": {"jsCode": STAMP_JS, "mode": "runOnceForEachItem"},
    "type": "n8n-nodes-base.code",
    "typeVersion": 2,
    "position": [-540, 40],
    "id": uid("stamp-view"),
    "name": "Stamp view binary name",
}

UPLOAD_AI_JS = (SCRIPTS / "n8n-upload-ai-view-to-cloudinary.js").read_text(encoding="utf-8")

UPLOAD_AI_NODE = {
    "parameters": {"jsCode": UPLOAD_AI_JS, "mode": "runOnceForEachItem"},
    "type": "n8n-nodes-base.code",
    "typeVersion": 2,
    "position": [-360, 40],
    "id": uid("upload-ai-view"),
    "name": "Upload AI view to Cloudinary",
}

MERGE_NODE = {
    "parameters": {"jsCode": MERGE_JS, "mode": "runOnceForEachItem"},
    "type": "n8n-nodes-base.code",
    "typeVersion": 2,
    "position": [-270, 40],
    "id": uid("merge-cloudinary-meta"),
    "name": "Merge Cloudinary view metadata",
}

PACK_NODE = {
    "parameters": {"jsCode": PACK_JS, "mode": "runOnceForAllItems"},
    "type": "n8n-nodes-base.code",
    "typeVersion": 2,
    "position": [-180, 40],
    "id": uid("pack-mannequin"),
    "name": "Pack gateway mannequin views",
}


def node_by_name(nodes, name: str):
    return next((n for n in nodes if n.get("name") == name), None)


def ensure_node(nodes, spec):
    existing = node_by_name(nodes, spec["name"])
    if existing:
        spec = {**spec, "id": existing["id"], "position": existing.get("position", spec["position"])}
        existing.clear()
        existing.update(spec)
        return existing
    nodes.append(spec)
    return spec


def rewire(connections, src, dst, branch=0, dst_index=0):
    connections.setdefault(src, {"main": [[]]})
    while len(connections[src]["main"]) <= branch:
        connections[src]["main"].append([])
    connections[src]["main"][branch] = [
        {"node": dst, "type": "main", "index": dst_index}
    ]


def disconnect(connections, src, dst):
    if src not in connections:
        return
    for branch in connections[src].get("main", []):
        branch[:] = [c for c in branch if c.get("node") != dst]


def patch_workflow(path: Path) -> None:
    data = json.loads(path.read_text(encoding="utf-8"))
    nodes = data["nodes"]
    conn = data["connections"]

    ensure_node(nodes, BUILD_NODE)
    ensure_node(nodes, ROUTE_NODE)
    ensure_node(nodes, OPENAI_IMAGE_NODE)
    ensure_node(nodes, JOIN_NODE)
    ensure_node(nodes, STAMP_NODE)
    ensure_node(nodes, UPLOAD_AI_NODE)
    ensure_node(nodes, MERGE_NODE)
    ensure_node(nodes, PACK_NODE)

    resolve = node_by_name(nodes, "Resolve product image")
    if resolve:
        resolve.setdefault("parameters", {})
        resolve["parameters"]["jsCode"] = RESOLVE_JS
        resolve["parameters"]["mode"] = "runOnceForAllItems"

    # Analyze → Build → IF. Material (true) skips OpenAI. Front/side generate, then Join.
    disconnect(conn, "Analyze image", "Portal generate AI views")
    disconnect(conn, "Build mannequin view jobs", "Generate mannequin view")
    disconnect(conn, "Generate mannequin view", "Stamp view binary name")
    rewire(conn, "Analyze image", "Build mannequin view jobs", 0)
    rewire(conn, "Build mannequin view jobs", "Material uses source photo", 0)
    rewire(conn, "Material uses source photo", "Join mannequin views", 0, 0)
    rewire(conn, "Material uses source photo", "Generate mannequin view", 1, 0)
    rewire(conn, "Generate mannequin view", "Join mannequin views", 0, 1)
    rewire(conn, "Join mannequin views", "Stamp view binary name", 0)
    rewire(conn, "Stamp view binary name", "Upload AI view to Cloudinary", 0)
    rewire(conn, "Upload AI view to Cloudinary", "Merge Cloudinary view metadata", 0)
    rewire(conn, "Merge Cloudinary view metadata", "Pack gateway mannequin views", 0)
    rewire(conn, "Pack gateway mannequin views", "Resolve product image", 0)

    sticky = node_by_name(nodes, "Portal Webhook Setup") or node_by_name(nodes, "Sticky Note")
    note = (
        "\n\n**Gateway mannequin views (3 URLs):** Analyze → Build (3 items) → "
        "Material uses source photo (true = real photo, false = OpenAI) → Join → "
        "Stamp → Upload AI view to Cloudinary (**each item**) → Pack → Resolve. "
        "OpenAI is **gpt-image-1-mini**, quality **low**, input fidelity **low** "
        "(Gateway does not offer high on this model). "
        "**Portal generate AI views** is bypassed — keep Render `PORTAL_AI_VIEWS_PROVIDER=mock`."
    )
    if sticky and "use_source_photo" not in sticky["parameters"].get("content", ""):
        sticky["parameters"]["content"] = sticky["parameters"].get("content", "") + note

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
