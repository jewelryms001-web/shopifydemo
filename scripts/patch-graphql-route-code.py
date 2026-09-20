#!/usr/bin/env python3
"""Replace flaky IF node with Code router for GraphQL enrich branch."""
import json
from pathlib import Path
from uuid import uuid4

ROOT = Path(__file__).resolve().parent.parent
WORKFLOW = ROOT / "ShopifyProductAdd.V2.json"

ROUTE_JS = r"""const item = $input.first().json;
const shouldSkip = item.skip === true
  || String(item.skip).toLowerCase() === 'true'
  || !item.body?.query;
// Output 0 → Shopify GraphQL enrich | Output 1 → skip (no category/disclosures)
if (shouldSkip) {
  return [[], [{ json: { ...item, graphql_skipped: true } }]];
}
return [[{ json: item }], []];
"""


def main():
    data = json.loads(WORKFLOW.read_text())
    if_name = "Needs GraphQL enrich?"
    route_name = "Route GraphQL enrich"

    data["nodes"] = [n for n in data["nodes"] if n.get("name") != if_name]

    route_node = {
        "parameters": {
            "mode": "runOnceForAllItems",
            "jsCode": ROUTE_JS,
        },
        "type": "n8n-nodes-base.code",
        "typeVersion": 2,
        "position": [200, -120],
        "id": str(uuid4()),
        "name": route_name,
    }

    # Keep stable id if re-patching
    for n in data["nodes"]:
        if n.get("name") == route_name:
            route_node = n
            route_node["parameters"] = {
                "mode": "runOnceForAllItems",
                "jsCode": ROUTE_JS,
            }
            break
    else:
        data["nodes"].append(route_node)

    conn = data["connections"]
    conn["Prepare Shopify GraphQL enrich"] = {
        "main": [[{"node": route_name, "type": "main", "index": 0}]]
    }
    conn[route_name] = {
        "main": [
            [{"node": "Shopify GraphQL enrich", "type": "main", "index": 0}],
            [{"node": "Prepare variant stock updates", "type": "main", "index": 0}],
        ]
    }
    conn.pop(if_name, None)

    WORKFLOW.write_text(json.dumps(data, indent=2) + "\n")
    print(f"Replaced {if_name} with {route_name} (Code router, 2 outputs)")


if __name__ == "__main__":
    main()
