#!/usr/bin/env python3
"""Rebuild Build Shopify product Code node from VARIANTS + ORG + workflow-build-tail.js."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKFLOW = ROOT / "ShopifyProductAdd.V2.json"


def strip_module_export(js: str) -> str:
    return re.sub(r"\nif \(typeof module.*", "", js)


def main() -> None:
    variants = strip_module_export((ROOT / "scripts/n8n-shopify-variants.js").read_text())
    org = strip_module_export((ROOT / "scripts/n8n-shopify-organization.js").read_text())
    tail = (ROOT / "scripts/workflow-build-tail.js").read_text().strip()

    js = f"{variants}\n\n{org}\n\n{tail}\n"
    data = json.loads(WORKFLOW.read_text())
    for node in data["nodes"]:
        if node.get("name") == "Build Shopify product":
            node["parameters"]["jsCode"] = js
            break
    else:
        raise SystemExit("Build Shopify product node not found")

    raw = WORKFLOW.read_text()
    ensure_ascii = raw.isascii()
    WORKFLOW.write_text(json.dumps(data, indent=2, ensure_ascii=ensure_ascii) + "\n")
    print("Synced Build Shopify product node")


if __name__ == "__main__":
    main()
