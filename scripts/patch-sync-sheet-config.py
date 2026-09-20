#!/usr/bin/env python3
"""Sync all Google Sheets nodes + Update sheet scraped mappings from sheet-config.py."""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from sheet_config import (
    SCRAPE_WRITE_COLUMNS,
    SHEET_GID,
    SPREADSHEET_ID,
    SKU_ACTIVE,
    SKU_VALIDATE,
    TRIGGER_URL,
)

WORKFLOW = ROOT / "ShopifyProductAdd.V2.json"

SKU_SCHEMA = [
    {
        "id": "SKU",
        "displayName": "SKU",
        "required": False,
        "defaultMatch": True,
        "canBeUsedToMatch": True,
        "type": "string",
    }
]

URL_SCHEMA = [
    {
        "id": "Product URL",
        "displayName": "Product URL",
        "required": False,
        "defaultMatch": True,
        "canBeUsedToMatch": True,
        "type": "string",
    },
    {
        "id": "SKU",
        "displayName": "SKU",
        "required": False,
        "defaultMatch": False,
        "canBeUsedToMatch": True,
        "type": "string",
    },
]


def sheet_ref():
    return {
        "documentId": {"__rl": True, "value": SPREADSHEET_ID, "mode": "id"},
        "sheetName": {"__rl": True, "value": SHEET_GID, "mode": "id"},
    }


def scrape_schema():
    entries = []
    for col_id in SCRAPE_WRITE_COLUMNS:
        entries.append({
            "id": col_id,
            "displayName": col_id,
            "required": False,
            "defaultMatch": col_id == "SKU",
            "canBeUsedToMatch": col_id in ("SKU", "Product URL"),
            "type": "string",
        })
    return entries


def apply_sku_match(cols, sku_expr):
    vals = cols.setdefault("value", {})
    cols["value"] = {"SKU": sku_expr, **{k: v for k, v in vals.items() if k != "SKU"}}
    cols["matchingColumns"] = ["SKU"]
    cols["schema"] = SKU_SCHEMA


def remove_colors_from_formula_keys(js: str) -> str:
    """Colors is user sell-colors picker — not a formula overlay."""
    return js.replace("  'Colors',\n", "")


def fix_prepare_scrape_write(js: str) -> str:
    if "'Colors': s.Colors || ''" in js:
        return js
    return js.replace(
        "    'Sizes': s.Sizes || '',\n    // Colors: lookup formula on sheet",
        "    'Sizes': s.Sizes || '',\n    'Colors': s.Colors || '',\n    // Sell colors: user/scrape picker",
    ).replace(
        "    'Sizes': s.Sizes || '',\n    // Colors: lookup formula on sheet — do not write from scrape\n",
        "    'Sizes': s.Sizes || '',\n    'Colors': s.Colors || '',\n    // Sell colors: scrape pre-fill; user can override\n",
    )


def main():
    data = json.loads(WORKFLOW.read_text())

    update_sku = {
        "Update sheet listing": SKU_ACTIVE,
        "Update sheet QA score": SKU_ACTIVE,
        "Update sheet Shopify URLs": SKU_ACTIVE,
        "Update sheet QA failed": SKU_ACTIVE,
        "Update sheet scraped": SKU_VALIDATE,
        "Update sheet scrape blocked": SKU_VALIDATE,
    }

    for node in data["nodes"]:
        name = node.get("name", "")
        p = node.get("parameters", {})
        ntype = node.get("type", "")

        if name == "Google Sheets Trigger":
            p["documentId"] = sheet_ref()["documentId"]
            p["sheetName"] = sheet_ref()["sheetName"]

        elif "googleSheets" in ntype:
            if p.get("operation") in {"read", "update"}:
                p["documentId"] = sheet_ref()["documentId"]
                p["sheetName"] = sheet_ref()["sheetName"]
            if p.get("operation") == "update" and name in update_sku:
                apply_sku_match(p["columns"], update_sku[name])
            if name == "Update sheet scraped":
                p["columns"] = {
                    "mappingMode": "defineBelow",
                    "value": dict(SCRAPE_WRITE_COLUMNS),
                    "matchingColumns": ["SKU"],
                    "schema": scrape_schema(),
                }

        elif name == "Prepare sheet scrape write":
            p["jsCode"] = fix_prepare_scrape_write(p["jsCode"])

        elif name in ("Active product row", "Merge refreshed lookup"):
            p["jsCode"] = remove_colors_from_formula_keys(p["jsCode"])

    WORKFLOW.write_text(json.dumps(data, indent=2) + "\n")
    print(f"Synced sheet config gid={SHEET_GID} into {WORKFLOW}")


if __name__ == "__main__":
    main()
