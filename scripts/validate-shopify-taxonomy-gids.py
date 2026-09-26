#!/usr/bin/env python3
"""Fail CI if lookup/shopify-taxonomy-gids.json maps keywords to wrong taxonomy names."""
from __future__ import annotations

import json
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MAP_PATH = ROOT / "lookup" / "shopify-taxonomy-gids.json"
TAXONOMY_URL = (
    "https://raw.githubusercontent.com/Shopify/product-taxonomy/main/dist/en/categories.json"
)


def load_taxonomy_names() -> dict[str, str]:
    req = urllib.request.Request(TAXONOMY_URL, headers={"User-Agent": "shopifydemo-validate/1.0"})
    with urllib.request.urlopen(req, timeout=120) as resp:
        raw = json.loads(resp.read().decode())

    out: dict[str, str] = {}

    def flat(x: object) -> None:
        if isinstance(x, dict):
            if "id" in x and "name" in x:
                sid = str(x["id"]).split("/")[-1]
                out[sid] = str(x.get("name") or "")
            for v in x.values():
                flat(v)
        elif isinstance(x, list):
            for i in x:
                flat(i)

    flat(raw)
    return out


def main() -> int:
    data = json.loads(MAP_PATH.read_text())
    keywords: dict[str, str] = data.get("keywords") or {}
    forbidden: dict[str, list[str]] = data.get("_forbidden_name_substrings") or {}

    try:
        names = load_taxonomy_names()
    except Exception as e:
        print(f"WARN: could not fetch taxonomy ({e}); skipping live name checks")
        names = {}

    errors: list[str] = []

    for kw, short in sorted(keywords.items()):
        if not short or short.startswith("_"):
            continue
        name = names.get(short, "")
        if names and not name:
            errors.append(f"{kw} → {short}: unknown taxonomy id")
            continue
        for bad in forbidden.get(kw, []):
            if bad.lower() in name.lower():
                errors.append(f"{kw} → {short} resolves to '{name}' (forbidden substring {bad!r})")

    # Regression: jacket must not be Clothing Tops > Cardigans
    jacket_id = keywords.get("jacket", "")
    if names and jacket_id:
        jname = names.get(jacket_id, "")
        if "cardigan" in jname.lower():
            errors.append(f"jacket maps to Cardigans ({jacket_id}) — use Outerwear leaf (e.g. aa-1-10-2-14 trucker)")

    trucker_id = keywords.get("trucker", "")
    if trucker_id and trucker_id != "aa-1-10-2-14" and names:
        tname = names.get(trucker_id, "")
        if "trucker" not in tname.lower():
            errors.append(f"trucker should map to Trucker Jackets leaf, got {trucker_id} ({tname})")

    if errors:
        print("shopify-taxonomy-gids validation FAILED:")
        for e in errors:
            print(f"  - {e}")
        return 1

    print(f"shopify-taxonomy-gids OK ({len(keywords)} keywords)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
