#!/usr/bin/env python3
"""Add Disclosures to sheet formula overlay keys in workflow."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKFLOW = ROOT / "ShopifyProductAdd.V2.json"

KEY_INSERT = "  'Prompt Category',\n"
KEY_ADD = "  'Prompt Category',\n  'Disclosure preset ID',\n  'Disclosures',\n"


def main():
    data = json.loads(WORKFLOW.read_text())
    for node in data["nodes"]:
        if node.get("name") not in ("Active product row", "Merge refreshed lookup"):
            continue
        js = node["parameters"]["jsCode"]
        if "'Disclosures'," in js:
            continue
        if KEY_INSERT in js:
            js = js.replace(KEY_INSERT, KEY_ADD, 1)
        node["parameters"]["jsCode"] = js

    sticky = next((n for n in data["nodes"] if n.get("name") == "Sheet Input Data"), None)
    if sticky and "DisclosureLibrary" not in sticky["parameters"]["content"]:
        sticky["parameters"]["content"] = sticky["parameters"]["content"].replace(
            "**PromptLibrary** — AI prompts by Prompt ID",
            "**DisclosureLibrary** — care/fit disclosures by category (auto → Shopify metafield)\n\n**PromptLibrary** — AI prompts by Prompt ID",
        )

    WORKFLOW.write_text(json.dumps(data, indent=2) + "\n")
    print("Patched Disclosures formula overlay into", WORKFLOW)


if __name__ == "__main__":
    main()
