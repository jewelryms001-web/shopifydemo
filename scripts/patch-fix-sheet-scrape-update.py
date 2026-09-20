#!/usr/bin/env python3
"""Fix Update sheet scraped column mappings + Lululemon browser detection in Active product row."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKFLOW = ROOT / "ShopifyProductAdd.V2.json"

SPREADSHEET_ID = "1iV7qRLtQ0hLrDUd6MA8cJCLz36kliDB28C3Y1rvX8JQ"
SHEET_GID = "2126173338"
TRIGGER_URL = "={{ $('Google Sheets Trigger').first().json['Product URL'] }}"
SKU_VALIDATE = "={{ $('Validate sheet row').first().json.validated_sku }}"

BROWSER_DOMAINS = [
    "macys.com", "mango.com", "express.com", "nordstrom.com", "zara.com",
    "hm.com", "asos.com", "uniqlo.com", "gap.com", "oldnavy.com",
    "lululemon.com", "calvinklein.us", "calvinklein.com", "tommy.com",
    "abercrombie.com", "ralphlauren.com",
]

SCRAPE_WRITE_VALUE = {
    "SKU": SKU_VALIDATE,
    "Product URL": TRIGGER_URL,
    "Title": "={{ $json.Title }}",
    "Description": "={{ $json.Description }}",
    "Product image URL": "={{ $json['Product image URL'] }}",
    "Competitor price": "={{ $json['Competitor price'] }}",
    "Competitor currency": "={{ $json['Competitor currency'] }}",
    "Sizes": "={{ $json.Sizes }}",
    "Scraped variants": "={{ $json['Scraped variants'] }}",
    "Tags": "={{ $json.Tags }}",
    "Scrape Status": "={{ $json['Scrape Status'] }}",
    "Source Product URL": "={{ $json['Source Product URL'] }}",
    "Scrape method": "={{ $json['Scrape method'] }}",
}


def schema_entry(col_id: str, *, match: bool = False, can_match: bool = False) -> dict:
    return {
        "id": col_id,
        "displayName": col_id,
        "required": False,
        "defaultMatch": match,
        "canBeUsedToMatch": can_match,
        "type": "string",
    }


def build_schema() -> list:
    entries = []
    for col_id in SCRAPE_WRITE_VALUE:
        entries.append(schema_entry(
            col_id,
            match=(col_id == "SKU"),
            can_match=col_id in ("SKU", "Product URL"),
        ))
    return entries


def fix_active_product_row(code: str) -> str:
    domains_js = json.dumps(BROWSER_DOMAINS)
    replacement = f"""function browserDomain(url) {{
  const host = String(url || '').replace(/^https?:\\/\\//, '').split('/')[0].replace(/^www\\./, '').toLowerCase();
  const hard = {domains_js};
  return hard.some((d) => host === d || host.endsWith('.' + d));
}}"""
    return re.sub(
        r"function browserDomain\(url\) \{[\s\S]*?\n\}",
        replacement,
        code,
        count=1,
    )


def fix_prepare_scrape_write(code: str) -> str:
    return code.replace(
        "'Scrape method': s['Scrape method'] || '' || 'SCRAPED',",
        "'Scrape method': s['Scrape method'] || s.scrape_method || s.fetch_method || '',",
    )


def main():
    data = json.loads(WORKFLOW.read_text())

    for node in data["nodes"]:
        name = node.get("name", "")
        p = node.get("parameters", {})

        if name == "Update sheet scraped":
            p["documentId"] = {"__rl": True, "value": SPREADSHEET_ID, "mode": "id"}
            p["sheetName"] = {"__rl": True, "value": SHEET_GID, "mode": "id"}
            p["columns"] = {
                "mappingMode": "defineBelow",
                "value": SCRAPE_WRITE_VALUE,
                "matchingColumns": ["SKU"],
                "schema": build_schema(),
            }
            node["credentials"] = {
                "googleSheetsOAuth2Api": {"name": "Google Sheets account"},
            }

        elif name == "Update sheet scrape blocked":
            cols = p.setdefault("columns", {})
            vals = cols.setdefault("value", {})
            vals.setdefault("Scrape method", "={{ $json['Scrape method'] || 'blocked' }}")
            vals.setdefault("Scrape Status", "={{ $json['Scrape Status'] }}")
            cols["matchingColumns"] = ["SKU"]
            cols["schema"] = [
                schema_entry("SKU", match=True, can_match=True),
                schema_entry("Product URL", can_match=True),
                schema_entry("Scrape Status"),
                schema_entry("Scrape method"),
                schema_entry("QA Status"),
                schema_entry("QA Issues"),
            ]

        elif name == "Active product row":
            p["jsCode"] = fix_active_product_row(p["jsCode"])

        elif name == "Prepare sheet scrape write":
            p["jsCode"] = fix_prepare_scrape_write(p["jsCode"])

    WORKFLOW.write_text(json.dumps(data, indent=2) + "\n")
    print("Fixed Update sheet scraped mappings + browser domain list in", WORKFLOW)


if __name__ == "__main__":
    main()
