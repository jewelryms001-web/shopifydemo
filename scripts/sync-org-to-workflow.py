#!/usr/bin/env python3
"""Sync scripts/n8n-shopify-organization.js into embedded workflow Code nodes."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKFLOWS = [
    ROOT / "ShopifyProductAdd.V2.json",
    ROOT / "PortalShopiProAddV5.10.7.json",
]
ORG_JS = re.sub(
    r"\nif \(typeof module.*",
    "",
    (ROOT / "scripts/n8n-shopify-organization.js").read_text(),
)

PREPARE_TAIL = r"""
const product = $('Create a product').first().json;
const row = $('Merge refreshed lookup').first().json;
const aiRaw = $('AI write listing').first().json;
let listingText = aiRaw.output?.[0]?.content?.[0]?.text || aiRaw.text || '';
listingText = String(listingText).replace(/```json|```/g, '').trim();
let listing = {};
try { listing = JSON.parse(listingText); } catch { listing = {}; }

const enrich = ORG.buildGraphqlEnrichment(row, product.id, listing);
return [{ json: enrich }];
"""


def main():
    for workflow in WORKFLOWS:
        raw = workflow.read_text()
        ensure_ascii = raw.isascii()
        data = json.loads(raw)
        updated = 0
        for node in data["nodes"]:
            name = node.get("name", "")
            if name == "Prepare Shopify GraphQL enrich":
                node["parameters"]["jsCode"] = ORG_JS + PREPARE_TAIL
                updated += 1
        if not updated:
            raise SystemExit(f"No ORG nodes updated in {workflow.name}")
        workflow.write_text(json.dumps(data, indent=2, ensure_ascii=ensure_ascii) + "\n")
        print(f"Synced ORG into {updated} node(s) in {workflow.name}")


if __name__ == "__main__":
    main()
