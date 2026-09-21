#!/usr/bin/env python3
"""Fix Needs GraphQL enrich? IF — boolean notEqual on skip was routing to false branch."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKFLOW = ROOT / "ShopifyProductAdd.V2.json"


def main():
    data = json.loads(WORKFLOW.read_text())
    for node in data["nodes"]:
        if node.get("name") != "Needs GraphQL enrich?":
            continue
        cond = node["parameters"]["conditions"]["conditions"][0]
        cond["leftValue"] = "={{ $json.skip }}"
        cond["rightValue"] = True
        cond["operator"] = {
            "type": "boolean",
            "operation": "false",
            "singleValue": True,
        }
        print("Fixed Needs GraphQL enrich? → TRUE branch when skip is false")
        break
    else:
        raise SystemExit("Needs GraphQL enrich? node not found")

    WORKFLOW.write_text(json.dumps(data, indent=2) + "\n")


if __name__ == "__main__":
    main()
