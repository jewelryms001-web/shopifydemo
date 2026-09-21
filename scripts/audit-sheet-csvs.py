#!/usr/bin/env python3
"""Quick readiness check for Master_Sheetv1 CSV exports."""
import csv
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

REQUIRED_HEADERS = [
    "Product URL",
    "Force browser",
    "Prompt ID",
    "Scrape Status",
    "QA Status",
    "Shopify Product URL",
    "Batch run",
]

LIBRARIES = [
    "sheet-lookup-tables.csv",
    "sheet-prompt-library.csv",
    "sheet-variant-library.csv",
    "sheet-disclosure-library.csv",
]


def main() -> int:
    products = ROOT / "sheet-products.csv"
    if not products.exists():
        print("MISSING sheet-products.csv")
        return 1

    with products.open(encoding="utf-8") as f:
        reader = csv.DictReader(f)
        header = reader.fieldnames or []
        rows = list(reader)

    missing = [h for h in REQUIRED_HEADERS if h not in header]
    if missing:
        print("Products header missing:", ", ".join(missing))
        return 1

    with (ROOT / "sheet-prompt-library.csv").open(encoding="utf-8") as f:
        pids = {r["prompt_id"] for r in csv.DictReader(f)}

    url_rows = []
    issues = []
    for i, row in enumerate(rows, start=2):
        url = (row.get("Product URL") or "").strip()
        if not url.startswith("http"):
            continue
        pid = (row.get("Prompt ID") or "").strip()
        batch = (row.get("Batch run") or "").strip()
        url_rows.append((i, url[:70], pid, batch))
        if pid and pid not in pids:
            issues.append(f"Row {i}: unknown Prompt ID '{pid}'")
        if batch and batch.upper() not in ("GO", "DONE", "SKIP", ""):
            issues.append(f"Row {i}: Batch run should be GO, DONE, SKIP, or empty — got '{batch}'")

    for lib in LIBRARIES:
        p = ROOT / lib
        if not p.exists():
            issues.append(f"Missing {lib}")
            continue
        n = sum(1 for _ in open(p, encoding="utf-8")) - 1
        if n < 1:
            issues.append(f"{lib} has no data rows")

    print(f"Products: {len(header)} columns, {len(rows)} formula rows, {len(url_rows)} seeded URLs")
    for r in url_rows:
        print(f"  row {r[0]}: {r[2] or '(default)'} batch={r[3] or '-'} | {r[1]}")

    if issues:
        print("\nIssues:")
        for x in issues:
            print(" -", x)
        return 1

    print("\nOK for batch: import CSVs to sheet, set Batch run=GO on rows, activate workflow.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
