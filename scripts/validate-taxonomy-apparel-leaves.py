#!/usr/bin/env python3
import json
import sys
from pathlib import Path

PATH = Path(__file__).resolve().parent.parent / "lookup" / "taxonomy-apparel-leaves.json"


def main() -> int:
    if not PATH.exists():
        print(f"Missing {PATH} — run: python3 scripts/build-taxonomy-apparel-index.py")
        return 1
    data = json.loads(PATH.read_text(encoding="utf-8"))
    leaves = data.get("leaves") or []
    if len(leaves) < 100:
        print(f"Too few leaves ({len(leaves)})")
        return 1
    ids = {x.get("id") for x in leaves}
    if "aa-1-10-2-14" not in ids:
        print("Missing adult Trucker Jackets (aa-1-10-2-14)")
        return 1
    print(f"taxonomy-apparel-leaves OK ({len(leaves)} clothing leaves)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
