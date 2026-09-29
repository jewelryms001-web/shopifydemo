#!/usr/bin/env python3
"""Add Variant build source/count to post-create Google Sheets update nodes."""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORKFLOWS = [
    ROOT / "ShopifyProductAdd.V2.json",
    ROOT / "PortalShopiProAddV5.10.7.json",
]

BUILD_SOURCE_EXPR = (
    "={{ $('Build Shopify product').item.json.variant_build_source "
    "|| $('Build Shopify product').item.json.variant_source || '' }}"
)
BUILD_COUNT_EXPR = "={{ $('Build Shopify product').item.json.variant_count || '' }}"


def patch_workflow(path: Path) -> None:
    data = json.loads(path.read_text(encoding="utf-8"))
    patched = 0
    for node in data.get("nodes", []):
        params = node.get("parameters") or {}
        if params.get("operation") != "update":
            continue
        cols = params.get("columns") or {}
        value = cols.get("value")
        if not isinstance(value, dict):
            continue
        if "Shopify Product URL" not in value and "Batch run" not in value:
            continue
        if value.get("Variant build source") == BUILD_SOURCE_EXPR:
            continue
        value["Variant build source"] = BUILD_SOURCE_EXPR
        value["Variant build count"] = BUILD_COUNT_EXPR
        patched += 1
    if patched:
        path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{path.name}: patched {patched} sheet update node(s)")


def main() -> None:
    for wf in WORKFLOWS:
        if not wf.exists():
            raise SystemExit(f"Missing workflow: {wf}")
        patch_workflow(wf)


if __name__ == "__main__":
    main()
