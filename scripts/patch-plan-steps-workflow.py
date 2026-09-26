#!/usr/bin/env python3
"""Apply sheet-model plan steps 2–5 to both n8n workflow JSON files."""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKFLOWS = [
    ROOT / "ShopifyProductAdd.V2.json",
    ROOT / "PortalShopiProAddV5.10.7.json",
]

PARSE_GRAPHQL_JS = (ROOT / "scripts" / "n8n-parse-graphql-enrich-result.js").read_text()
ORG_JS = re.sub(
    r"\nif \(typeof module.*",
    "",
    (ROOT / "scripts" / "n8n-shopify-organization.js").read_text(),
)
PREPARE_GRAPHQL_TAIL = """
const product = $('Create a product').first().json;
const row = $('Merge refreshed lookup').first().json;
const aiRaw = $('AI write listing').first().json;
let listingText = aiRaw.output?.[0]?.content?.[0]?.text || aiRaw.text || '';
listingText = String(listingText).replace(/```json|```/g, '').trim();
let listing = {};
try { listing = JSON.parse(listingText); } catch { listing = {}; }

const enrich = ORG.buildGraphqlEnrichment(row, product.id, listing);
return [{ json: enrich }];
"""

QA_ISSUES_EXPR = """={{ (() => {
  const parts = [];
  try {
    const g = $('Parse GraphQL enrich result').first().json;
    if (g?.graphql_errors) parts.push('Shopify enrich: ' + g.graphql_errors);
    else if (g?.graphql_ok === false) parts.push('Shopify enrich: unknown error');
    else {
      if (g?.category_gid && g.graphql_ok) parts.push('Category set: ' + g.category_gid);
      if (g?.shopify_type && g.graphql_ok) parts.push('Type set: ' + g.shopify_type);
    }
  } catch {}
  return parts.join(' | ');
})() }}"""

SHOPIFY_CATEGORY_EXPR = """={{ (() => {
  try {
    const g = $('Parse GraphQL enrich result').first().json;
    if (g?.category_gid) return g.category_gid;
  } catch {}
  try { return $('Build Shopify product').first().json.category_gid || ''; } catch {}
  return '';
})() }}"""

PRODUCT_TYPE_EXPR = """={{ (() => {
  try {
    const g = $('Parse GraphQL enrich result').first().json;
    if (g?.shopify_type) return g.shopify_type;
  } catch {}
  try {
    return $('Build Shopify product').first().json.shopify_payload?.product?.product_type || '';
  } catch {}
  return '';
})() }}"""


def patch_active_photoroom_skip(js: str) -> str:
    old = """merged.skip_photoroom = Boolean(
  isReusableImgbbUrl(generatedImage) &&
  merged.has_valid_image &&
  qaRetry &&
  !shopifyProductUrl
);"""
    new = """const batchRun = String(merged['Batch run'] || '').trim().toUpperCase();
const portalRetry = batchRun === 'RETRY' || batchRun === 'GO';

merged.skip_photoroom = Boolean(
  isReusableImgbbUrl(generatedImage) &&
  merged.has_valid_image &&
  qaRetry &&
  (!shopifyProductUrl || portalRetry)
);"""
    if old in js:
        return js.replace(old, new)
    if "portalRetry" in js:
        return js
    raise SystemExit("Active product row: skip_photoroom block not found")


def patch_prepare_page(js: str) -> str:
    needle = "const structured = SCRAPE.buildStructuredProduct(body, productUrl, shopifyLayer);"
    insert = "body = SCRAPE.trimHtmlForParse(body);\n\nconst structured = SCRAPE.buildStructuredProduct(body, productUrl, shopifyLayer);"
    if needle not in js:
        return js
    if "SCRAPE.trimHtmlForParse(body)" in js.split(needle)[0][-200:]:
        return js
    return js.replace(needle, insert, 1)


def patch_workflow(path: Path) -> None:
    raw = path.read_text()
    ensure_ascii = raw.isascii()
    data = json.loads(raw)
    for node in data["nodes"]:
        name = node.get("name", "")
        params = node.get("parameters", {})
        js = params.get("jsCode")
        if name == "Parse GraphQL enrich result" and js is not None:
            params["jsCode"] = PARSE_GRAPHQL_JS
        elif name == "Prepare Shopify GraphQL enrich" and js is not None:
            params["jsCode"] = ORG_JS + PREPARE_GRAPHQL_TAIL
        elif name == "Active product row" and js:
            params["jsCode"] = patch_active_photoroom_skip(js)
        elif name == "Prepare page for scrape" and js:
            params["jsCode"] = patch_prepare_page(js)
        elif name == "Update sheet Shopify URLs":
            cols = params.get("columns", {}).get("value", {})
            if isinstance(cols, dict):
                cols["Shopify Category"] = SHOPIFY_CATEGORY_EXPR
                cols["Product category"] = PRODUCT_TYPE_EXPR
                cols["Type"] = PRODUCT_TYPE_EXPR
                cols["QA Issues"] = QA_ISSUES_EXPR
    path.write_text(json.dumps(data, indent=2, ensure_ascii=ensure_ascii) + "\n")
    print(f"Patched {path.name}")


def main() -> None:
    for wf in WORKFLOWS:
        if not wf.exists():
            raise SystemExit(f"Missing workflow: {wf}")
        patch_workflow(wf)


if __name__ == "__main__":
    main()
