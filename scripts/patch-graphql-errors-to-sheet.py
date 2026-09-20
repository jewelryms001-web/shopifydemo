#!/usr/bin/env python3
"""Append Shopify GraphQL enrich errors to QA Issues on LIVE_DRAFT sheet write."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKFLOW = ROOT / "ShopifyProductAdd.V2.json"

QA_EXPR = """={{ (() => {
  const parts = [];
  try {
    const g = $('Parse GraphQL enrich result').first().json;
    if (g?.graphql_errors) parts.push('Shopify enrich: ' + g.graphql_errors);
    else if (g?.graphql_ok === false) parts.push('Shopify enrich: unknown error');
    else if (g?.category_gid && g.graphql_ok) parts.push('Category set: ' + g.category_gid);
  } catch {}
  return parts.join(' | ');
})() }}"""


def main():
    data = json.loads(WORKFLOW.read_text())
    for node in data["nodes"]:
        if node.get("name") != "Update sheet Shopify URLs":
            continue
        cols = node["parameters"]["columns"]["value"]
        cols["QA Issues"] = QA_EXPR
        print("Patched QA Issues on Update sheet Shopify URLs")
        break
    else:
        raise SystemExit("Update sheet Shopify URLs node not found")

    WORKFLOW.write_text(json.dumps(data, indent=2) + "\n")


if __name__ == "__main__":
    main()
