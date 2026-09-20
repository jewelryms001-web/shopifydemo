#!/usr/bin/env python3
"""Add GraphQL step after product create: Shopify Category + Disclosures metafield."""
import json
import re
import subprocess
import sys
from pathlib import Path
from uuid import uuid4

ROOT = Path(__file__).resolve().parent.parent
WORKFLOW = ROOT / "ShopifyProductAdd.V2.json"

ORG_JS = re.sub(r"\nif \(typeof module.*", "", (ROOT / "scripts/n8n-shopify-organization.js").read_text())

PREPARE_GQL_JS = ORG_JS + r"""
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

ROUTE_JS = (
    "const item = $input.first().json;\n"
    "const shouldSkip = item.skip === true\n"
    "  || String(item.skip).toLowerCase() === 'true'\n"
    "  || !item.body?.query;\n"
    "if (shouldSkip) {\n"
    "  return [[], [{ json: { ...item, graphql_skipped: true } }]];\n"
    "}\n"
    "return [[{ json: item }], []];\n"
)

PARSE_GQL_JS = r"""const res = $input.first().json;
const prep = $('Prepare Shopify GraphQL enrich').first().json;
const errors = [];
function collect(branch) {
  if (!branch) return;
  for (const e of branch.userErrors || []) {
    if (e?.message) errors.push(e.message);
  }
}
collect(res.data?.setCategory);
collect(res.data?.setDisclosures);
if (res.errors?.length) {
  for (const e of res.errors) errors.push(e.message || JSON.stringify(e));
}
return [{
  json: {
    graphql_ok: errors.length === 0,
    graphql_errors: errors.join(' | ') || '',
    category_gid: prep.category_gid || '',
    disclosures_set: Boolean(prep.disclosures),
  },
}];
"""


def main():
    subprocess.run([sys.executable, str(ROOT / "scripts" / "patch-suggested-shopify-fallback.py")], check=True)

    data = json.loads(WORKFLOW.read_text())
    names = {n.get("name") for n in data["nodes"]}

    prepare_node = {
        "parameters": {"jsCode": PREPARE_GQL_JS},
        "type": "n8n-nodes-base.code",
        "typeVersion": 2,
        "position": [120, -120],
        "id": str(uuid4()),
        "name": "Prepare Shopify GraphQL enrich",
    }
    route_node = {
        "parameters": {
            "mode": "runOnceForAllItems",
            "jsCode": ROUTE_JS,
        },
        "type": "n8n-nodes-base.code",
        "typeVersion": 2,
        "position": [200, -120],
        "id": str(uuid4()),
        "name": "Route GraphQL enrich",
    }
    ROUTE_JS = (
        "const item = $input.first().json;\n"
        "const shouldSkip = item.skip === true\n"
        "  || String(item.skip).toLowerCase() === 'true'\n"
        "  || !item.body?.query;\n"
        "if (shouldSkip) {\n"
        "  return [[], [{ json: { ...item, graphql_skipped: true } }]];\n"
        "}\n"
        "return [[{ json: item }], []];\n"
    )
    gql_node = {
        "parameters": {
            "method": "POST",
            "url": "https://8kqexi-2j.myshopify.com/admin/api/2025-01/graphql.json",
            "authentication": "predefinedCredentialType",
            "nodeCredentialType": "shopifyOAuth2Api",
            "sendBody": True,
            "specifyBody": "json",
            "jsonBody": "={{ JSON.stringify($('Prepare Shopify GraphQL enrich').first().json.body) }}",
            "options": {},
        },
        "type": "n8n-nodes-base.httpRequest",
        "typeVersion": 4.5,
        "position": [280, -200],
        "id": str(uuid4()),
        "name": "Shopify GraphQL enrich",
        "onError": "continueRegularOutput",
        "credentials": {"shopifyOAuth2Api": {"name": "Shopify account"}},
    }
    parse_node = {
        "parameters": {"jsCode": PARSE_GQL_JS},
        "type": "n8n-nodes-base.code",
        "typeVersion": 2,
        "position": [360, -200],
        "id": str(uuid4()),
        "name": "Parse GraphQL enrich result",
    }

    replace = {
        "Prepare Shopify GraphQL enrich", "Needs GraphQL enrich?",
        "Shopify GraphQL enrich", "Parse GraphQL enrich result",
    }
    data["nodes"] = [n for n in data["nodes"] if n.get("name") not in replace]
    data["nodes"].extend([prepare_node, if_node, gql_node, parse_node])

    conn = data["connections"]
    conn["Create a product"] = {
        "main": [[{"node": "Prepare Shopify GraphQL enrich", "type": "main", "index": 0}]]
    }
    conn["Prepare Shopify GraphQL enrich"] = {
        "main": [[{"node": "Needs GraphQL enrich?", "type": "main", "index": 0}]]
    }
    conn["Needs GraphQL enrich?"] = {
        "main": [
            [{"node": "Shopify GraphQL enrich", "type": "main", "index": 0}],
            [{"node": "Prepare variant stock updates", "type": "main", "index": 0}],
        ]
    }
    conn["Shopify GraphQL enrich"] = {
        "main": [[{"node": "Parse GraphQL enrich result", "type": "main", "index": 0}]]
    }
    conn["Parse GraphQL enrich result"] = {
        "main": [[{"node": "Prepare variant stock updates", "type": "main", "index": 0}]]
    }

    WORKFLOW.write_text(json.dumps(data, indent=2) + "\n")
    print("Patched GraphQL category + Disclosures enrich into", WORKFLOW)


if __name__ == "__main__":
    main()
