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
LIST_JS = (SCRIPTS / "n8n-list-product-images-for-shopify.js").read_text(encoding="utf-8")
PICK_SIDE_JS = (SCRIPTS / "n8n-pick-side-for-angle-check.js").read_text(encoding="utf-8")
DECIDE_SIDE_JS = (SCRIPTS / "n8n-decide-side-retry.js").read_text(encoding="utf-8")
RELEASE_SIDE_JS = (SCRIPTS / "n8n-release-stamped-views.js").read_text(encoding="utf-8")
PREPARE_SIDE_JS = (SCRIPTS / "n8n-prepare-side-retry.js").read_text(encoding="utf-8")
NORMALIZE_SIDE_JS = (SCRIPTS / "n8n-normalize-side-retry.js").read_text(encoding="utf-8")
APPLY_SIDE_JS = (SCRIPTS / "n8n-apply-side-result.js").read_text(encoding="utf-8")

SIDE_ANGLE_PROMPT = (
    "Look only at the camera angle of the garment. Ignore color and pattern.\n"
    "Return JSON only: {\"angle\":\"side\"} or {\"angle\":\"front\"}\n"
    "Use side only when the body is in profile: one sleeve is visible and the chest is not facing the camera.\n"
    "Use front when both sleeves are visible or the chest pocket faces the camera."
)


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


def code_node(name: str, js: str, mode: str, position: list) -> dict:
    return {
        "parameters": {"jsCode": js, "mode": mode},
        "type": "n8n-nodes-base.code",
        "typeVersion": 2,
        "position": position,
        "id": uid("side-node"),
        "name": name,
    }


def angle_node(name: str, position: list) -> dict:
    return {
        "parameters": {
            "modelId": {"__rl": True, "value": "gpt-4o", "mode": "list", "cachedResultName": "GPT-4O"},
            "resource": "image",
            "operation": "analyze",
            "text": SIDE_ANGLE_PROMPT,
            "inputType": "base64",
            "options": {"simplify": True, "detail": "low"},
            "binaryPropertyName": "data",
        },
        "type": "@n8n/n8n-nodes-langchain.openAi",
        "typeVersion": 2.3,
        "position": position,
        "id": uid("side-angle"),
        "name": name,
        "credentials": {"openAiApi": {"id": None, "name": "", "__aiGatewayManaged": True}},
    }


PICK_SIDE_NODE = code_node("Pick side for angle check", PICK_SIDE_JS, "runOnceForAllItems", [-480, 220])
CHECK_SIDE_NODE = angle_node("Check side angle", [-300, 220])
DECIDE_SIDE_NODE = code_node("Decide side retry", DECIDE_SIDE_JS, "runOnceForAllItems", [-120, 220])
RELEASE_SIDE_NODE = code_node("Release stamped views", RELEASE_SIDE_JS, "runOnceForAllItems", [220, 80])
PREPARE_SIDE_NODE = code_node("Prepare side retry", PREPARE_SIDE_JS, "runOnceForAllItems", [220, 360])
NORMALIZE_SIDE_NODE = code_node("Normalize side retry", NORMALIZE_SIDE_JS, "runOnceForEachItem", [560, 360])
APPLY_SIDE_NODE = code_node("Apply side result", APPLY_SIDE_JS, "runOnceForAllItems", [860, 360])

SIDE_IF_NODE = {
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
                    "id": "side-needs-retry",
                    "leftValue": "={{ $json.side_retry ? 'yes' : 'no' }}",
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
    "position": [40, 220],
    "id": uid("side-retry-if"),
    "name": "Side needs retry?",
}

RETRY_SIDE_NODE = {
    "parameters": {
        "resource": "image",
        "operation": "edit",
        "modelId": {"__rl": True, "value": "gpt-image-1-mini", "mode": "list"},
        "prompt": "={{ $json.prompt }}",
        "images": {"values": [{"binaryPropertyName": "data"}]},
        "n": 1,
        "size": "1024x1024",
        "quality": "low",
        "options": {"inputFidelity": "low", "background": "opaque"},
    },
    "type": "@n8n/n8n-nodes-langchain.openAi",
    "typeVersion": 2.3,
    "position": [400, 360],
    "id": uid("retry-side"),
    "name": "Retry side view",
    "credentials": {"openAiApi": {"id": None, "name": "", "__aiGatewayManaged": True}},
}

CHECK_RETRY_NODE = angle_node("Check retried side angle", [720, 360])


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
    ensure_node(nodes, PICK_SIDE_NODE)
    ensure_node(nodes, CHECK_SIDE_NODE)
    ensure_node(nodes, DECIDE_SIDE_NODE)
    ensure_node(nodes, SIDE_IF_NODE)
    ensure_node(nodes, RELEASE_SIDE_NODE)
    ensure_node(nodes, PREPARE_SIDE_NODE)
    ensure_node(nodes, RETRY_SIDE_NODE)
    ensure_node(nodes, NORMALIZE_SIDE_NODE)
    ensure_node(nodes, CHECK_RETRY_NODE)
    ensure_node(nodes, APPLY_SIDE_NODE)

    listed = node_by_name(nodes, "List product images for Shopify")
    if listed:
        listed.setdefault("parameters", {})
        listed["parameters"]["jsCode"] = LIST_JS
        listed["parameters"]["mode"] = "runOnceForAllItems"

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
    disconnect(conn, "Stamp view binary name", "Upload AI view to Cloudinary")
    rewire(conn, "Stamp view binary name", "Pick side for angle check", 0)
    rewire(conn, "Pick side for angle check", "Check side angle", 0)
    rewire(conn, "Check side angle", "Decide side retry", 0)
    rewire(conn, "Decide side retry", "Side needs retry?", 0)
    rewire(conn, "Side needs retry?", "Prepare side retry", 0)
    rewire(conn, "Side needs retry?", "Release stamped views", 1)
    rewire(conn, "Release stamped views", "Upload AI view to Cloudinary", 0)
    rewire(conn, "Prepare side retry", "Retry side view", 0)
    rewire(conn, "Retry side view", "Normalize side retry", 0)
    rewire(conn, "Normalize side retry", "Check retried side angle", 0)
    rewire(conn, "Check retried side angle", "Apply side result", 0)
    rewire(conn, "Apply side result", "Upload AI view to Cloudinary", 0)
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
