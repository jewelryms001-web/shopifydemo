#!/usr/bin/env python3
"""
Build lookup/taxonomy-apparel-leaves.json from Shopify product taxonomy (apparel leaves only).
Run locally or in CI when upgrading taxonomy — not on every portal request.

  curl -sL -o /tmp/categories.json \\
    https://raw.githubusercontent.com/Shopify/product-taxonomy/main/dist/en/categories.json
  python3 scripts/build-taxonomy-apparel-index.py /tmp/categories.json
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "lookup" / "taxonomy-apparel-leaves.json"


def main() -> None:
    src = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/categories.json")
    raw = json.loads(src.read_text(encoding="utf-8"))
    out: list[dict] = []

    def flat(x: object) -> None:
        if isinstance(x, dict):
            if "id" in x and "name" in x:
                fn = str(x.get("full_name") or "")
                if fn.startswith("Apparel & Accessories") and " > Clothing" in fn:
                    children = x.get("children") or []
                    if not children:
                        sid = str(x["id"]).split("/")[-1]
                        out.append({"id": sid, "name": x.get("name"), "full_name": fn})
            for v in x.values():
                flat(v)
        elif isinstance(x, list):
            for i in x:
                flat(i)

    flat(raw)
    OUT.write_text(json.dumps({"leaves": out}, ensure_ascii=False, indent=2) + "\n")
    print(f"Wrote {len(out)} apparel leaves to {OUT}")


if __name__ == "__main__":
    main()
