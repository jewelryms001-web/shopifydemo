#!/usr/bin/env python3
"""Embed sheet-disclosure-library.csv into scripts/n8n-shopify-organization.js."""
import csv
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CSV_PATH = ROOT / "sheet-disclosure-library.csv"
ORG_PATH = ROOT / "scripts" / "n8n-shopify-organization.js"


def load_rows() -> list[dict]:
    with CSV_PATH.open(newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def js_library(rows: list[dict]) -> str:
    lines = ["ORG.DISCLOSURE_LIBRARY = ["]
    for row in rows:
        lines.append(f"  {json.dumps(row, ensure_ascii=False)},")
    lines.append("];")
    return "\n".join(lines)


def main() -> None:
    rows = load_rows()
    org = ORG_PATH.read_text(encoding="utf-8")
    block = js_library(rows)

    if "ORG.DISCLOSURE_LIBRARY = [" in org:
        org = re.sub(
            r"ORG\.DISCLOSURE_LIBRARY = \[[\s\S]*?\];",
            block,
            org,
            count=1,
        )
    else:
        org = org.replace(
            "const ORG = {};",
            f"const ORG = {{}};\n\n{block}",
            1,
        )

    ORG_PATH.write_text(org, encoding="utf-8")
    print(f"Updated {ORG_PATH} with {len(rows)} disclosure rows from {CSV_PATH.name}")


if __name__ == "__main__":
    main()
