#!/usr/bin/env python3
"""Inject lookup/shopify-taxonomy-gids.json into scripts/n8n-shopify-organization.js."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MAP_PATH = ROOT / "lookup" / "shopify-taxonomy-gids.json"
ORG_PATH = ROOT / "scripts" / "n8n-shopify-organization.js"


def js_object(mapping: dict[str, str], prefix: str) -> str:
    lines = ["ORG.TAXONOMY_GIDS = {"]
    for key in sorted(mapping.keys(), key=lambda k: (k.startswith("-"), k)):
        gid = mapping[key]
        if not gid.startswith("gid://"):
            gid = f"gid://shopify/TaxonomyCategory/{gid}"
        q = json.dumps(key)
        lines.append(f"  {q}: '{gid}',")
    lines.append("};")
    return "\n".join(lines)


def js_constants(constants: dict[str, str]) -> str:
    out = []
    for name, short in constants.items():
        gid = short if short.startswith("gid://") else f"gid://shopify/TaxonomyCategory/{short}"
        out.append(f"const {name} = '{gid}';")
    return "\n".join(out)


def main() -> None:
    data = json.loads(MAP_PATH.read_text())
    keywords = data.get("keywords") or {}
    constants = data.get("constants") or {
        "SHIRTS": keywords.get("shirt", "aa-1-13-7"),
        "TSHIRTS": keywords.get("tshirt", "aa-1-13-8"),
        "DRESSES": keywords.get("dress", "aa-1-4"),
        "OUTERWEAR": keywords.get("jacket", "aa-1-10-2-11"),
        "TRUCKER": keywords.get("trucker", "aa-1-10-2-14"),
    }

    org = ORG_PATH.read_text()
    new_gids = js_object(keywords, "gid://shopify/TaxonomyCategory/")
    org = re.sub(
        r"ORG\.TAXONOMY_GIDS = \{[\s\S]*?\};",
        new_gids,
        org,
        count=1,
    )
    new_const = js_constants(constants)
    org = re.sub(
        r"const SHIRTS = 'gid://shopify/TaxonomyCategory/[^']+';[\s\S]*?"
        r"const TRUCKER = 'gid://shopify/TaxonomyCategory/[^']+';",
        new_const,
        org,
        count=1,
    )
    ORG_PATH.write_text(org)
    print(f"Updated {ORG_PATH} from {MAP_PATH}")


if __name__ == "__main__":
    main()
