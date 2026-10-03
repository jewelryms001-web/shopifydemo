#!/usr/bin/env python3
"""Generate sheet-first-test-row.csv — values-only Master_Sheetv1 seed (portal enrich mode)."""
import csv
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "sheet-first-test-row.csv"
PROMPTS = ROOT / "sheet-prompt-library.csv"

# Must match live Master_Sheetv1 + portal clear/write lists (incl. A1 image view columns).
HEADER = [
    "Product URL",
    "Force browser",
    "Vendor",
    "Product category",
    "Variant profile",
    "Variant preset ID",
    "Option 1 name",
    "Option 1 values",
    "Option 2 name",
    "Option 2 values",
    "Option 3 name",
    "Option 3 values",
    "Collection",
    "Title",
    "Description",
    "Product image URL",
    "Competitor price",
    "Competitor currency",
    "Sizes",
    "Colors",
    "Lengths",
    "Scraped variants",
    "Variant build source",
    "Variant build count",
    "Price",
    "SKU",
    "Inventory quantity",
    "Prompt ID",
    "Prompt Title",
    "Prompt Description",
    "Prompt Tags",
    "Prompt SEO title",
    "Prompt SEO description",
    "Prompt Image alt",
    "Prompt Category",
    "Disclosure preset ID",
    "Shopify Category",
    "Disclosures",
    "Status",
    "Tags",
    "SEO title",
    "SEO description",
    "Image alt text",
    "Scrape Status",
    "Scrape method",
    "Source Product URL",
    "Source Title",
    "Source Description",
    "QA Status",
    "AI Score",
    "Overlap %",
    "QA Issues",
    "URL handle",
    "Generated Front URL",
    "Generated Back URL",
    "Generated Material URL",
    "Image views status",
    "Model face ID",
    "Generated Image URL",
    "Shopify Image URL",
    "Shopify Product URL",
    "Batch run",
]

MANGO_URL = (
    "https://shop.mango.com/us/en/p/men/shirts/linen/"
    "regular-fit-100-linen-shirt/37031400/51/00"
)


def load_prompt(prompt_id: str) -> dict[str, str]:
    with PROMPTS.open(encoding="utf-8", newline="") as f:
        for row in csv.reader(f):
            if row[0].strip() != prompt_id:
                continue
            return {
                "Prompt ID": row[0],
                "Prompt Title": row[2] if len(row) > 2 else "",
                "Prompt Description": row[3] if len(row) > 3 else "",
                "Prompt Tags": row[4] if len(row) > 4 else "",
                "Prompt SEO title": row[5] if len(row) > 5 else "",
                "Prompt SEO description": row[6] if len(row) > 6 else "",
                "Prompt Image alt": row[7] if len(row) > 7 else "",
                "Prompt Category": row[8] if len(row) > 8 else "",
            }
    raise SystemExit(f"prompt {prompt_id!r} not found in {PROMPTS.name}")


def seed_row() -> dict[str, str]:
    prompt_id = "mango-linen-qa90"
    prompts = load_prompt(prompt_id)
    row = {h: "" for h in HEADER}
    row.update(
        {
            "Product URL": MANGO_URL,
            "Vendor": "Mango",
            "Product category": "Men > Shirts > Linen",
            "Variant profile": "clothing_alpha",
            "Variant preset ID": "uk-shirts",
            "Option 1 name": "Size",
            "Option 1 values": "XS,S,M,L,XL,XXL",
            "Option 2 name": "Color",
            "Option 2 values": "Black,Navy,White,Grey,Beige,Red,Olive,Tan,Blue,Burgundy",
            "Collection": "mens-shirts",
            "Inventory quantity": "1",
            "Prompt ID": prompt_id,
            "Disclosure preset ID": "uk-shirts",
            "Shopify Category": "gid://shopify/TaxonomyCategory/aa-1-13-7",
            **prompts,
        }
    )
    return row


def main() -> None:
    row = seed_row()
    values = [row[h] for h in HEADER]
    if len(values) != len(HEADER):
        raise SystemExit("internal: row width mismatch")
    with OUT.open("w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(HEADER)
        w.writerow(values)
    print(f"Wrote {OUT} — {len(HEADER)} columns, 1 seed row ({MANGO_URL[:48]}…)")


if __name__ == "__main__":
    main()
