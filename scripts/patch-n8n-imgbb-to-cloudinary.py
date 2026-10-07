#!/usr/bin/env python3
"""Replace ImgBB HTTP nodes with Cloudinary Code uploads (credentials via n8n $vars / $env)."""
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

RENAME = {
    "Upload to ImgBB": "Upload to Cloudinary",
    "Upload AI view to ImgBB": "Upload AI view to Cloudinary",
    "Merge ImgBB view metadata": "Merge Cloudinary view metadata",
}

UPLOAD_PHOTO = {
    "Upload to Cloudinary": ("n8n-upload-to-cloudinary.js", "runOnceForAllItems"),
    "Upload AI view to Cloudinary": ("n8n-upload-ai-view-to-cloudinary.js", "runOnceForEachItem"),
    "Merge Cloudinary view metadata": ("n8n-merge-cloudinary-view-meta.js", "runOnceForEachItem"),
    "Pack gateway mannequin views": ("n8n-pack-gateway-mannequin-views.js", "runOnceForAllItems"),
    "Resolve product image": ("n8n-resolve-product-image.js", "runOnceForAllItems"),
}


def node_by_name(nodes, name: str):
    return next((n for n in nodes if n.get("name") == name), None)


def code_node(name: str, js: str, mode: str, position: list, node_id: str | None = None) -> dict:
    return {
        "parameters": {"jsCode": js, "mode": mode},
        "type": "n8n-nodes-base.code",
        "typeVersion": 2,
        "position": position,
        "id": node_id or str(uuid.uuid4()),
        "name": name,
    }


def rename_connections(conn: dict) -> None:
    for src, block in list(conn.items()):
        new_src = RENAME.get(src, src)
        for branch in block.get("main", []):
            for link in branch:
                old = link.get("node")
                if old in RENAME:
                    link["node"] = RENAME[old]
        if new_src != src:
            conn[new_src] = conn.pop(src)


def patch_workflow(path: Path) -> None:
    data = json.loads(path.read_text(encoding="utf-8"))
    nodes = data["nodes"]

    for old, new in RENAME.items():
        node = node_by_name(nodes, old)
        if not node:
            node = node_by_name(nodes, new)
            if not node:
                continue
        else:
            node["name"] = new
        if new in UPLOAD_PHOTO:
            script, mode = UPLOAD_PHOTO[new]
            js = (SCRIPTS / script).read_text(encoding="utf-8")
            pos = node.get("position", [0, 0])
            nid = node.get("id")
            spec = code_node(new, js, mode, pos, nid)
            node.clear()
            node.update(spec)

    for name, (script, mode) in UPLOAD_PHOTO.items():
        if name in RENAME.values() and name.startswith("Upload"):
            continue
        node = node_by_name(nodes, name)
        if not node:
            continue
        if node.get("type") == "n8n-nodes-base.code":
            js = (SCRIPTS / script).read_text(encoding="utf-8")
            node.setdefault("parameters", {})
            node["parameters"]["jsCode"] = js
            node["parameters"]["mode"] = mode

    # Restore image binary error text
    restore = node_by_name(nodes, "Restore image binary")
    if restore and "ImgBB" in restore.get("parameters", {}).get("jsCode", ""):
        restore["parameters"]["jsCode"] = restore["parameters"]["jsCode"].replace(
            "cannot upload to ImgBB", "cannot upload to Cloudinary"
        ).replace("ImgBB multipart", "Cloudinary upload")

    rename_connections(data.setdefault("connections", {}))

    # Sticky note hint
    for node in nodes:
        if node.get("type") == "n8n-nodes-base.stickyNote":
            c = node.get("parameters", {}).get("content", "")
            if "ImgBB" in c and "Cloudinary" not in c:
                node["parameters"]["content"] = c.replace("ImgBB", "Cloudinary").replace(
                    "IMGBB_API_KEY", "CLOUDINARY_URL"
                )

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
