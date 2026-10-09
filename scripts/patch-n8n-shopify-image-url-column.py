#!/usr/bin/env python3
"""Do not write Cloudinary URL into Shopify Image URL when uploads failed."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILES = [ROOT / "PortalShopiProAddV5.10.7.json", ROOT / "ShopifyProductAdd.V2.json"]

EXPR = "={{ $('Shopify image result').item.json.shopify_image_url || '' }}"


def main() -> None:
    for path in FILES:
        data = json.loads(path.read_text(encoding="utf-8"))
        for node in data.get("nodes", []):
            if node.get("name") != "Update sheet Shopify URLs":
                continue
            cols = node.get("parameters", {}).get("columns", {}).get("value", {})
            if "Shopify Image URL" in cols:
                cols["Shopify Image URL"] = EXPR
                cols["Generated Image URL"] = (
                    "={{ $('Shopify image result').item.json.generated_front_url "
                    "|| $('Resolve product image').item.json.frontUrl "
                    "|| $('Resolve product image').item.json.data.url || '' }}"
                )
        path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"OK: {path.name}")


if __name__ == "__main__":
    main()
