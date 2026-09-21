#!/usr/bin/env python3
"""Route GraphQL enrich: single-output flag + IF (n8n rejects empty multi-output arrays)."""
import json
from pathlib import Path
from uuid import uuid4

ROOT = Path(__file__).resolve().parent.parent
WORKFLOW = ROOT / "ShopifyProductAdd.V2.json"

FLAG_JS = r"""const item = $input.first().json;
const shouldSkip = item.skip === true
  || String(item.skip).toLowerCase() === 'true'
  || !item.body?.query;
return [{
  json: {
    ...item,
    needs_graphql_enrich: !shouldSkip,
    graphql_skipped: shouldSkip,
  },
}];
"""

IF_NODE = {
    "parameters": {
        "conditions": {
            "options": {
                "caseSensitive": True,
                "leftValue": "",
                "typeValidation": "loose",
                "version": 3,
            },
            "conditions": [{
                "id": "needs-graphql-enrich",
                "leftValue": "={{ $json.needs_graphql_enrich }}",
                "rightValue": True,
                "operator": {
                    "type": "boolean",
                    "operation": "true",
                    "singleValue": True,
                },
            }],
            "combinator": "and",
        },
        "looseTypeValidation": True,
        "options": {},
    },
    "type": "n8n-nodes-base.if",
    "typeVersion": 2.3,
    "position": [280, -120],
}


def main():
    data = json.loads(WORKFLOW.read_text())
    route_name = "Route GraphQL enrich"
    if_name = "Needs GraphQL enrich?"

    route_id = None
    for n in data["nodes"]:
        if n.get("name") == route_name:
            route_id = n["id"]
            n["parameters"] = {"jsCode": FLAG_JS}
            break
    if not route_id:
        route_id = str(uuid4())
        data["nodes"].append({
            "parameters": {"jsCode": FLAG_JS},
            "type": "n8n-nodes-base.code",
            "typeVersion": 2,
            "position": [200, -120],
            "id": route_id,
            "name": route_name,
        })

    if_node = None
    for n in data["nodes"]:
        if n.get("name") == if_name:
            if_node = n
            if_node["parameters"] = IF_NODE["parameters"]
            break
    if not if_node:
        if_node = {**IF_NODE, "id": str(uuid4()), "name": if_name}
        data["nodes"].append(if_node)

    conn = data["connections"]
    conn["Prepare Shopify GraphQL enrich"] = {
        "main": [[{"node": route_name, "type": "main", "index": 0}]]
    }
    conn[route_name] = {
        "main": [[{"node": if_name, "type": "main", "index": 0}]]
    }
    conn[if_name] = {
        "main": [
            [{"node": "Shopify GraphQL enrich", "type": "main", "index": 0}],
            [{"node": "Prepare variant stock updates", "type": "main", "index": 0}],
        ]
    }

    WORKFLOW.write_text(json.dumps(data, indent=2) + "\n")
    print(f"Patched {route_name} (single output) + {if_name} (boolean true)")


if __name__ == "__main__":
    main()
