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

    resolve_fn = """
ORG.resolveDisclosureFromLibrary = function resolveDisclosureFromLibrary(searchText, variantProfile) {
  const search = String(searchText || '').toLowerCase();
  const profile = String(variantProfile || '').trim();
  let bestRow = null;
  let bestPriority = -1;
  for (const row of ORG.DISCLOSURE_LIBRARY || []) {
    const kw = String(row.keyword || '').trim().toLowerCase();
    if (!kw || !search.includes(kw)) continue;
    const pri = parseInt(String(row.priority || '0'), 10);
    if (pri > bestPriority) {
      bestPriority = pri;
      bestRow = row;
    }
  }
  if (bestRow) {
    return {
      presetId: String(bestRow.preset_id || '').trim(),
      disclosures: String(bestRow.disclosure_text || '').trim(),
    };
  }
  const byProfile = (ORG.DISCLOSURE_LIBRARY || []).find(
    (r) => String(r.match_profile || '').trim() === profile,
  );
  if (byProfile) {
    return {
      presetId: String(byProfile.preset_id || '').trim(),
      disclosures: String(byProfile.disclosure_text || '').trim(),
    };
  }
  const fallback =
    (ORG.DISCLOSURE_LIBRARY || []).find((r) => String(r.preset_id || '').trim() === 'uk-general') ||
    (ORG.DISCLOSURE_LIBRARY || [])[(ORG.DISCLOSURE_LIBRARY || []).length - 1];
  return {
    presetId: String(fallback?.preset_id || 'uk-general').trim(),
    disclosures: String(fallback?.disclosure_text || '').trim(),
  };
};
"""

    if "ORG.resolveDisclosureFromLibrary" not in org:
        org = org.replace(
            "ORG.resolveDisclosures = function resolveDisclosures(row) {",
            resolve_fn
            + "\nORG.resolveDisclosures = function resolveDisclosures(row, listing) {",
            1,
        )

    org = re.sub(
        r"ORG\.resolveDisclosures = function resolveDisclosures\(row(?:, listing)?\) \{[\s\S]*?\n\};",
        """ORG.resolveDisclosures = function resolveDisclosures(row, listing) {
  const explicit = String(row.Disclosures || row.disclosures || '').trim();
  if (explicit) return explicit;
  const hay = ORG.buildTaxonomyHaystack(row, listing);
  const profile = String(row['Variant profile'] || row.variant_profile || '').trim();
  const hit = ORG.resolveDisclosureFromLibrary(hay, profile);
  return hit.disclosures || '';
};""",
        org,
        count=1,
    )

    ORG_PATH.write_text(org, encoding="utf-8")
    print(f"Updated {ORG_PATH} with {len(rows)} disclosure rows from {CSV_PATH.name}")


if __name__ == "__main__":
    main()
