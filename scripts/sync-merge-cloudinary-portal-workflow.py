#!/usr/bin/env python3
"""Inject n8n-merge-cloudinary-view-meta.js into PortalShopiProAddV5.10.7.json only (production workflow)."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKFLOW = ROOT / "PortalShopiProAddV5.10.7.json"
MERGE_JS = (ROOT / "scripts" / "n8n-merge-cloudinary-view-meta.js").read_text(encoding="utf-8")


def main() -> None:
    if not WORKFLOW.is_file():
        raise SystemExit(f"Missing {WORKFLOW}")
    data = json.loads(WORKFLOW.read_text(encoding="utf-8"))
    nodes = data.get("nodes") or []
    updated = False
    for node in nodes:
        if node.get("name") == "Merge Cloudinary view metadata":
            node.setdefault("parameters", {})["jsCode"] = MERGE_JS
            node["parameters"]["mode"] = "runOnceForEachItem"
            updated = True
            break
    if not updated:
        raise SystemExit('Node "Merge Cloudinary view metadata" not found')
    WORKFLOW.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"OK: synced Merge Cloudinary → {WORKFLOW.name}")


if __name__ == "__main__":
    main()