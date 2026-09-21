#!/usr/bin/env python3
"""Enforce internal-only SKUs (no competitor/website SKUs) in workflow + builders."""
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKFLOW = ROOT / "ShopifyProductAdd.V2.json"

IS_INTERNAL_FN = r"""
function isInternalSku(value) {
  const s = String(value || '').trim().toUpperCase();
  return /^[A-Z0-9]{2,4}-[A-Z0-9]{6}$/.test(s);
}

function resolveInternalSku(existing, category) {
  const s = String(existing || '').trim().toUpperCase();
  if (isInternalSku(s)) return s;
  return generateSku(category);
}
"""

VALIDATE_OLD = """  let sku = String(item['SKU'] || item['Variant SKU'] || '').trim();
  if (!sku) sku = generateSku(category);"""

VALIDATE_NEW = """  let sku = resolveInternalSku(item['SKU'] || item['Variant SKU'], category);"""

ACTIVE_PIN = r"""
const pinnedInternalSku = String(v.validated_sku || v.processing_sku || '').trim().toUpperCase();
"""

ACTIVE_PIN_APPLY = r"""
merged.validated_sku = pinnedInternalSku;
merged.processing_sku = pinnedInternalSku;
merged.SKU = pinnedInternalSku;
"""


def patch_validate(code: str) -> str:
    if "function resolveInternalSku" not in code:
        code = code.replace(
            "function generateSku(category) {",
            IS_INTERNAL_FN + "\nfunction generateSku(category) {",
            1,
        )
    if VALIDATE_OLD in code:
        code = code.replace(VALIDATE_OLD, VALIDATE_NEW, 1)
    elif "resolveInternalSku(item['SKU']" not in code:
        raise SystemExit("Validate sheet row SKU block not found — update patch-internal-sku.py")
    return code


def patch_active(code: str) -> str:
    if "pinnedInternalSku" not in code:
        code = code.replace(
            "const v = $('Validate sheet row').first().json;",
            "const v = $('Validate sheet row').first().json;\n" + ACTIVE_PIN.strip(),
            1,
        )
        code = code.replace(
            "merged._run_id = merged._run_id || `${Date.now()}-${merged.processing_sku}`;",
            ACTIVE_PIN_APPLY.strip()
            + "\n\nmerged._run_id = merged._run_id || `${Date.now()}-${merged.processing_sku}`;",
            1,
        )
    return code


def reinject_build_shopify(data: dict) -> None:
    variants_js = (ROOT / "scripts" / "n8n-shopify-variants.js").read_text()
    variants_js = re.sub(r"\nif \(typeof module.*", "", variants_js)
    org_path = ROOT / "scripts" / "n8n-shopify-organization.js"
    org_js = ""
    if org_path.exists():
        org_js = re.sub(r"\nif \(typeof module.*", "", org_path.read_text())

    for node in data["nodes"]:
        if node.get("name") != "Build Shopify product":
            continue
        existing = node["parameters"].get("jsCode", "")
        marker = "const row = $('Active product row')"
        if marker not in existing:
            continue
        tail = existing[existing.index(marker) :]
        prefix = variants_js + ("\n\n" + org_js if org_js else "") + "\n\n"
        node["parameters"]["jsCode"] = prefix + tail
        print("Re-injected variant builder into Build Shopify product")


def main() -> None:
    subprocess.run(
        [sys.executable, str(ROOT / "scripts" / "patch-production-scrape.py")],
        check=True,
    )

    data = json.loads(WORKFLOW.read_text())
    for node in data["nodes"]:
        name = node.get("name", "")
        if name == "Validate sheet row":
            node["parameters"]["jsCode"] = patch_validate(node["parameters"]["jsCode"])
            print("Patched Validate sheet row — internal SKU only")
        elif name == "Active product row":
            node["parameters"]["jsCode"] = patch_active(node["parameters"]["jsCode"])
            print("Pinned internal SKU in Active product row")
        elif name == "Prepare sheet scrape write":
            code = node["parameters"]["jsCode"]
            code = code.replace(
                "'SKU': s.SKU || s.validated_sku || s.processing_sku || '',",
                "'SKU': s.validated_sku || s.processing_sku || '',",
            )
            node["parameters"]["jsCode"] = code
            print("Prepare sheet scrape write — internal SKU only")

    reinject_build_shopify(data)
    WORKFLOW.write_text(json.dumps(data, indent=2) + "\n")
    print("Done:", WORKFLOW)


if __name__ == "__main__":
    main()
