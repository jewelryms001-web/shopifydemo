#!/usr/bin/env python3
"""Insert Read-all-rows + Schedule batch into ShopifyProductAdd.V2.json."""
import json
import uuid
from pathlib import Path

import sys

_SCRIPTS = Path(__file__).resolve().parent
if str(_SCRIPTS) not in sys.path:
    sys.path.insert(0, str(_SCRIPTS))
from workflow_json_io import write_workflow

ROOT = Path(__file__).resolve().parents[1]
WORKFLOW = ROOT / "ShopifyProductAdd.V2.json"
PORTAL_WORKFLOW = ROOT / "PortalShopiProAddV5.10.7.json"
VALIDATE_JS = (ROOT / "scripts/n8n-validate-sheet-row.js").read_text(encoding="utf-8")
BATCH_ROUTE_JS = (ROOT / "scripts/n8n-batch-route.js").read_text(encoding="utf-8")

DOC_ID = "1iV7qRLtQ0hLrDUd6MA8cJCLz36kliDB28C3Y1rvX8JQ"
SHEET_GID = "736825037"

PRODUCT_URL_EXPR = (
    "={{ $('Validate sheet row').first().json['Product URL'] "
    "|| $('Validate sheet row').first().json.source_product_url "
    "|| $('Google Sheets Trigger').first().json['Product URL'] }}"
)


def nid() -> str:
    return str(uuid.uuid4())


def read_all_rows_node() -> dict:
    return {
        "parameters": {
            "operation": "read",
            "documentId": {"__rl": True, "value": DOC_ID, "mode": "id"},
            "sheetName": {"__rl": True, "value": SHEET_GID, "mode": "id"},
            "options": {
                "outputFormatting": {
                    "values": {
                        "general": "UNFORMATTED_VALUE",
                        "date": "FORMATTED_STRING",
                    }
                }
            },
        },
        "type": "n8n-nodes-base.googleSheets",
        "typeVersion": 4.7,
        "position": [-1710, 0],
        "id": nid(),
        "name": "Read Master sheet rows",
        "credentials": {
            "googleSheetsOAuth2Api": {"name": "Google Sheets account"}
        },
    }


def schedule_node() -> dict:
    return {
        "parameters": {
            "rule": {
                "interval": [{"field": "minutes", "minutesInterval": 5}]
            }
        },
        "type": "n8n-nodes-base.scheduleTrigger",
        "typeVersion": 1.2,
        "position": [-1980, 120],
        "id": nid(),
        "name": "Schedule batch",
    }


def batch_route_node() -> dict:
    return {
        "parameters": {"jsCode": BATCH_ROUTE_JS},
        "type": "n8n-nodes-base.code",
        "typeVersion": 2,
        "position": [-1530, 0],
        "id": nid(),
        "name": "Batch route rows",
    }


def sticky_batch_note() -> dict:
    return {
        "parameters": {
            "content": (
                "## Batch + schedule\n\n"
                "**Sheet trigger:** still fires on Product URL change, but **Validate** now sees "
                "**all rows** (not only the changed row).\n\n"
                "**Schedule batch:** every 5 minutes, processes **one** row where **Batch run** = `GO` "
                "(top to bottom). Finished rows are skipped (Shopify URL / PASS).\n\n"
                "Set `GO` on rows 2–N, leave others blank. Optional: set `DONE` manually after review."
            )
        },
        "type": "n8n-nodes-base.stickyNote",
        "typeVersion": 1,
        "position": [-1980, -160],
        "id": nid(),
        "name": "Batch schedule help",
    }


def patch_validate(nodes: list) -> None:
    for node in nodes:
        if node.get("name") == "Validate sheet row":
            node["parameters"]["jsCode"] = VALIDATE_JS
            return
    raise SystemExit("Validate sheet row node not found")


def patch_product_url_lookups(nodes: list) -> int:
    count = 0
    for node in nodes:
        params = node.get("parameters") or {}
        filters = params.get("filtersUI") or {}
        for val in filters.get("values") or []:
            if val.get("lookupColumn") == "Product URL" and "Google Sheets Trigger" in str(
                val.get("lookupValue", "")
            ):
                val["lookupValue"] = PRODUCT_URL_EXPR
                count += 1
        cols = params.get("columns") or {}
        mapping = cols.get("value") or cols.get("mapping") or {}
        if isinstance(mapping, list):
            for m in mapping:
                if m.get("column") == "Product URL" and "Google Sheets Trigger" in str(
                    m.get("value", "")
                ):
                    m["value"] = PRODUCT_URL_EXPR
                    count += 1
        if isinstance(mapping, dict):
            for k, v in list(mapping.items()):
                if k == "Product URL" and "Google Sheets Trigger" in str(v):
                    mapping[k] = PRODUCT_URL_EXPR
                    count += 1
    return count


def main() -> None:
    wf = json.loads(WORKFLOW.read_text(encoding="utf-8"))
    nodes = wf["nodes"]
    names = {n["name"] for n in nodes}

    patch_validate(nodes)
    patch_product_url_lookups(nodes)

    if "Read Master sheet rows" not in names:
        nodes.extend(
            [
                sticky_batch_note(),
                schedule_node(),
                read_all_rows_node(),
                batch_route_node(),
            ]
        )

    conn = wf.setdefault("connections", {})

    # Sheet trigger → read all → batch route → validate
    conn["Google Sheets Trigger"] = {
        "main": [[{"node": "Read Master sheet rows", "type": "main", "index": 0}]]
    }
    conn["Schedule batch"] = {
        "main": [[{"node": "Read Master sheet rows", "type": "main", "index": 0}]]
    }
    conn["Read Master sheet rows"] = {
        "main": [[{"node": "Batch route rows", "type": "main", "index": 0}]]
    }
    conn["Batch route rows"] = {
        "main": [[{"node": "Validate sheet row", "type": "main", "index": 0}]]
    }

    write_workflow(WORKFLOW, wf)
    print(f"Patched {WORKFLOW}")

    if PORTAL_WORKFLOW.is_file():
        portal = json.loads(PORTAL_WORKFLOW.read_text(encoding="utf-8"))
        patch_validate(portal["nodes"])
        write_workflow(PORTAL_WORKFLOW, portal)
        print(f"Synced Validate sheet row JS -> {PORTAL_WORKFLOW.name}")


if __name__ == "__main__":
    main()
