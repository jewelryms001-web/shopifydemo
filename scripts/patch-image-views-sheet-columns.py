#!/usr/bin/env python3
"""A1: n8n sheet updates mirror Generated Front URL + Image views status with Photoroom path."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILES = [ROOT / "ShopifyProductAdd.V2.json", ROOT / "PortalShopiProAddV5.10.7.json"]

IMG_EXPR = (
    "={{ $('Resolve product image').item.json.data.image.url || "
    "$('Resolve product image').item.json.data.url || "
    "$('Resolve product image').item.json.data.display_url || '' }}"
)


def patch_workflow(path: Path) -> None:
    data = json.loads(path.read_text(encoding="utf-8"))
    touched = 0
    for node in data.get("nodes", []):
        if node.get("type") != "n8n-nodes-base.googleSheets":
            continue
        params = node.get("parameters", {})
        if params.get("operation") != "update":
            continue
        cols = params.get("columns", {}).get("value", {})
        if "Generated Image URL" not in cols:
            continue
        if cols.get("Generated Front URL") == IMG_EXPR:
            continue
        cols["Generated Front URL"] = IMG_EXPR
        cols["Image views status"] = "PHOTOROOM_FRONT"
        touched += 1
    if not touched:
        raise SystemExit(f"{path.name}: no Google Sheets update nodes patched")
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"OK: patched {touched} node(s) in {path.name}")


def main() -> None:
    for f in FILES:
        if not f.exists():
            raise SystemExit(f"missing {f}")
        patch_workflow(f)


if __name__ == "__main__":
    main()
