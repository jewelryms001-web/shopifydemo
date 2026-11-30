#!/usr/bin/env python3
"""Batch queue, ImgBB Shopify binary, overlap source, scrape source columns."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKFLOWS = [
    ROOT / "ShopifyProductAdd.V2.json",
    ROOT / "PortalShopiProAddV5.10.7.json",
]

OVERLAP_JS = (ROOT / "scripts/n8n-check-text-overlap.js").read_text(encoding="utf-8")
FETCH_BINARY_JS = (ROOT / "scripts/n8n-fetch-product-image-binary.js").read_text(encoding="utf-8")
RESOLVE_JS = (ROOT / "scripts/n8n-resolve-product-image.js").read_text(encoding="utf-8")

QA_USER_SOURCE_TITLE = (
    "Title: {{ $('Check text overlap').item.json.overlap_source_title "
    "|| $('Active product row').item.json['Source Title'] "
    "|| $('Active product row').item.json.Title }}\n"
)


def node_by_name(nodes, name):
    return next((n for n in nodes if n.get("name") == name), None)


def patch_active_skip_photoroom(js: str) -> str:
    old = (
        "const qaRetry = ['FAIL', 'FAIL_COPY', 'RETRY', ''].includes(qaStatus) || aiScore < 90;"
    )
    new = (
        "const qaRetry = ['FAIL', 'FAIL_COPY', 'RETRY', ''].includes(qaStatus) || aiScore < 90\n"
        "  || (['PASS', 'PASS_NO_IMAGE'].includes(qaStatus) && !shopifyProductUrl);"
    )
    if old in js:
        return js.replace(old, new)
    if "PASS_NO_IMAGE'].includes(qaStatus) && !shopifyProductUrl" in js:
        return js
    raise SystemExit("Active product row: qaRetry block not found")


def patch_prepare_scrape_write(js: str) -> str:
    if "'Source Title'" in js:
        return js
    anchor = "'Source Product URL': s['Source Product URL'] || productUrl,\n  },\n}];"
    insert = (
        "'Source Product URL': s['Source Product URL'] || productUrl,\n"
        "    'Source Title': s.scraped_competitor_title || s.Title || '',\n"
        "    'Source Description': s.scraped_raw_description || s.Description || '',\n"
        "  },\n}];"
    )
    if anchor not in js:
        raise SystemExit("Prepare sheet scrape write: anchor missing")
    return js.replace(anchor, insert)


def patch_download_node(node: dict) -> None:
    node["type"] = "n8n-nodes-base.code"
    node["typeVersion"] = 2
    node["parameters"] = {"jsCode": FETCH_BINARY_JS}
    if "credentials" in node:
        del node["credentials"]


def patch_qa_user(messages: list) -> None:
    for msg in messages:
        if msg.get("role") != "user":
            continue
        content = msg.get("content", "")
        if "=== ORIGINAL (competitor" in content and "overlap_source_title" not in content:
            content = content.replace(
                "Title: {{ $('Active product row').item.json.Title }}\n",
                QA_USER_SOURCE_TITLE,
            )
            msg["content"] = content


def patch_update_sheet_scraped_columns(cols: dict) -> None:
    cols["Source Title"] = (
        "={{ $json.scraped_competitor_title || $json['Source Title'] || '' }}"
    )
    cols["Source Description"] = (
        "={{ $json.scraped_raw_description || $json['Source Description'] || '' }}"
    )


def patch_ai_write_listing_competitor_facts(params: dict) -> None:
    vals = params.get("responses", {}).get("values", [])
    for item in vals:
        content = item.get("content", "")
        if "Scraped / sheet facts" not in content or "Source Title (competitor" in content:
            continue
        content = content.replace(
            "Title: {{ $('Active product row').item.json.Title }}",
            "Source Title (competitor facts only — do not copy): "
            "{{ $('Active product row').item.json['Source Title'] || "
            "$('Active product row').item.json.scraped_competitor_title || "
            "$('Active product row').item.json.Title }}",
        )
        content = content.replace(
            "Description: {{ $('Active product row').item.json.Description }}",
            "Source Description (competitor facts only — do not copy): "
            "{{ $('Active product row').item.json['Source Description'] || "
            "$('Active product row').item.json.scraped_raw_description || "
            "$('Active product row').item.json.Description }}",
        )
        item["content"] = content


def patch_workflow(workflow: Path) -> None:
    raw = workflow.read_text()
    ensure_ascii = raw.isascii()
    data = json.loads(raw)
    nodes = data["nodes"]

    overlap = node_by_name(nodes, "Check text overlap")
    if overlap:
        overlap["parameters"]["jsCode"] = OVERLAP_JS

    resolve = node_by_name(nodes, "Resolve product image")
    if resolve:
        resolve["parameters"]["jsCode"] = RESOLVE_JS

    download = node_by_name(nodes, "Download ImgBB for Shopify")
    if download:
        patch_download_node(download)

    active = node_by_name(nodes, "Active product row")
    if active:
        active["parameters"]["jsCode"] = patch_active_skip_photoroom(
            active["parameters"]["jsCode"]
        )

    prep = node_by_name(nodes, "Prepare sheet scrape write")
    if prep:
        prep["parameters"]["jsCode"] = patch_prepare_scrape_write(
            prep["parameters"]["jsCode"]
        )

    scraped_update = node_by_name(nodes, "Update sheet scraped")
    if scraped_update:
        cols = scraped_update["parameters"].get("columns", {}).get("value", {})
        if isinstance(cols, dict):
            patch_update_sheet_scraped_columns(cols)

    qa = node_by_name(nodes, "AI QA score listing")
    if qa:
        vals = qa["parameters"].get("responses", {}).get("values", [])
        patch_qa_user(vals)

    listing = node_by_name(nodes, "AI write listing")
    if listing:
        patch_ai_write_listing_competitor_facts(listing.get("parameters", {}))

    workflow.write_text(json.dumps(data, indent=2, ensure_ascii=ensure_ascii) + "\n")
    print("Patched batch/imgbb/qa into", workflow)


def main():
    for workflow in WORKFLOWS:
        patch_workflow(workflow)


if __name__ == "__main__":
    main()
