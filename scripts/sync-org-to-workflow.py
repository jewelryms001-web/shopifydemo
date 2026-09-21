#!/usr/bin/env python3
"""Sync scripts/n8n-shopify-organization.js into embedded workflow Code nodes."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKFLOW = ROOT / "ShopifyProductAdd.V2.json"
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
    data = json.loads(WORKFLOW.read_text())
    updated = 0
    for node in data["nodes"]:
        name = node.get("name", "")
        code = node.get("parameters", {}).get("jsCode", "")
        if name == "Prepare Shopify GraphQL enrich":
            node["parameters"]["jsCode"] = ORG_JS + PREPARE_TAIL
            updated += 1
        elif "ORG.TAXONOMY_GIDS" in code and "buildGraphqlEnrichment" in code:
            node["parameters"]["jsCode"] = ORG_JS + re.sub(
                r"/\* Phase 3:.*?\*/\s*",
                "",
                code,
                count=1,
                flags=re.S,
            ).split("const product = $('Create a product')")[0] + PREPARE_TAIL
            updated += 1
    if not updated:
        raise SystemExit("No ORG nodes updated")
    WORKFLOW.write_text(json.dumps(data, indent=2) + "\n")
    print(f"Synced ORG into {updated} workflow node(s)")


if __name__ == "__main__":
    main()
