#!/usr/bin/env python3
"""Sync repo JS libraries into both workflow JSON files.

Code nodes embed copies of scripts/n8n-scrape-extractors.js (as `SCRAPE`) and
scripts/n8n-shopify-variants.js + n8n-shopify-organization.js (Build Shopify product).
Editing the repo JS alone leaves n8n running the old copy, so run this before
re-importing a workflow into n8n.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKFLOWS = [
    ROOT / "ShopifyProductAdd.V2.json",
    ROOT / "PortalShopiProAddV5.10.7.json",
]

EXTRACTOR_HEADER = "/**\n * Production scrape extractors for n8n Code nodes."
EXTRACTOR_LAST_FN = "SCRAPE.mergeField = function mergeField"


def strip_module_export(js: str) -> str:
    return re.sub(r"\nif \(typeof module.*", "", js).rstrip() + "\n"


def extractors_js() -> str:
    js = strip_module_export((ROOT / "scripts/n8n-scrape-extractors.js").read_text())
    js = js.replace("const SCRAPE_EXTRACTORS = {};", "const SCRAPE = {};")
    return js.replace("SCRAPE_EXTRACTORS.", "SCRAPE.")


def build_shopify_js() -> str:
    variants = strip_module_export((ROOT / "scripts/n8n-shopify-variants.js").read_text())
    org = strip_module_export((ROOT / "scripts/n8n-shopify-organization.js").read_text())
    tail = (ROOT / "scripts/workflow-build-tail.js").read_text().strip()
    return f"{variants}\n\n{org}\n\n{tail}\n"


def replace_extractor_block(js_code: str, fresh: str) -> str | None:
    if EXTRACTOR_HEADER not in js_code:
        return None
    start = js_code.index(EXTRACTOR_HEADER)
    last_fn = js_code.find(EXTRACTOR_LAST_FN, start)
    if last_fn < 0:
        return None
    end = js_code.find("\n};\n", last_fn)
    if end < 0:
        return None
    end += len("\n};\n")
    return js_code[:start] + fresh + js_code[end:]


def main() -> None:
    fresh_extractors = extractors_js()
    fresh_build = build_shopify_js()

    for workflow in WORKFLOWS:
        raw = workflow.read_text()
        # Keep each file's existing unicode style so the diff stays limited to code changes.
        ensure_ascii = raw.isascii()
        data = json.loads(raw)
        updated = []
        for node in data["nodes"]:
            params = node.get("parameters", {})
            js_code = params.get("jsCode")
            if not js_code:
                continue
            if node.get("name") == "Build Shopify product":
                params["jsCode"] = fresh_build
                updated.append(node["name"])
                continue
            patched = replace_extractor_block(js_code, fresh_extractors)
            if patched and patched != js_code:
                params["jsCode"] = patched
                updated.append(node["name"])
        workflow.write_text(json.dumps(data, indent=2, ensure_ascii=ensure_ascii) + "\n")
        print(f"{workflow.name}: synced {len(updated)} nodes -> {', '.join(updated)}")


if __name__ == "__main__":
    main()
