#!/usr/bin/env python3
"""Add Vendor to scrape sheet write path (Prepare + Update sheet scraped)."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKFLOWS = [ROOT / "ShopifyProductAdd.V2.json", ROOT / "PortalShopiProAddV5.10.7.json"]

PREPARE_OLD = "'Source Description': s.scraped_raw_description || s.Description || '',\n  },\n}];"
PREPARE_NEW = (
    "'Source Description': s.scraped_raw_description || s.Description || '',\n"
    "    'Vendor': s.Vendor || s.validated_vendor || '',\n"
    "  },\n}];"
)

UPDATE_VENDOR_MAPPING = '"Vendor": "={{ $json.Vendor }}",\n            "Title":'
UPDATE_TITLE_MAPPING = '"Title":'

VENDOR_SCHEMA = {
    "id": "Vendor",
    "displayName": "Vendor",
    "required": False,
    "defaultMatch": False,
    "canBeUsedToMatch": False,
    "type": "string",
}


def patch_workflow(path: Path) -> None:
    data = json.loads(path.read_text(encoding="utf-8"))
    for node in data["nodes"]:
        name = node.get("name")
        if name == "Prepare sheet scrape write":
            js = node["parameters"]["jsCode"]
            if PREPARE_OLD not in js:
                raise SystemExit(f"{path.name}: Prepare sheet scrape write block not found")
            node["parameters"]["jsCode"] = js.replace(PREPARE_OLD, PREPARE_NEW, 1)
        if name == "Update sheet scraped":
            cols = node["parameters"]["columns"]
            val = cols["value"]
            if "Vendor" not in val:
                ordered: dict[str, str] = {}
                for k, v in val.items():
                    ordered[k] = v
                    if k == "Product URL":
                        ordered["Vendor"] = "={{ $json.Vendor }}"
                if "Vendor" not in ordered:
                    ordered = {"Vendor": "={{ $json.Vendor }}", **val}
                cols["value"] = ordered
            schema = cols.get("schema") or []
            if not any(s.get("id") == "Vendor" for s in schema):
                insert_at = next(
                    (i + 1 for i, s in enumerate(schema) if s.get("id") == "Product URL"),
                    1,
                )
                schema.insert(insert_at, VENDOR_SCHEMA)
                cols["schema"] = schema
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"OK: {path.name}")


def main() -> None:
    for wf in WORKFLOWS:
        patch_workflow(wf)


if __name__ == "__main__":
    main()
