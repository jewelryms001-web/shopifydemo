#!/usr/bin/env python3
"""Match sheet updates on Product URL; set Batch run=DONE on Shopify success."""
import json
from pathlib import Path

WORKFLOW = Path(__file__).resolve().parents[1] / "ShopifyProductAdd.V2.json"


def main() -> None:
    wf = json.loads(WORKFLOW.read_text(encoding="utf-8"))
    changed = 0
    for node in wf.get("nodes", []):
        if node.get("type") != "n8n-nodes-base.googleSheets":
            continue
        params = node.get("parameters") or {}
        if params.get("operation") != "update":
            continue
        cols = params.get("columns") or {}
        match = cols.get("matchingColumns") or []
        if match == ["SKU"]:
            cols["matchingColumns"] = ["Product URL"]
            changed += 1
        if node.get("name") == "Update sheet Shopify URLs":
            value = cols.get("value") or {}
            if "Batch run" not in value:
                value["Batch run"] = "DONE"
                cols["value"] = value
                changed += 1
    WORKFLOW.write_text(json.dumps(wf, indent=2) + "\n", encoding="utf-8")
    print(f"Patched sheet match + Batch run DONE ({changed} changes) -> {WORKFLOW}")


if __name__ == "__main__":
    main()
