#!/usr/bin/env python3
"""Build PortalShopiProAddV5.10.7.qa-first-images.json — QA pass before image generation."""

from __future__ import annotations

import copy
import json
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "PortalShopiProAddV5.10.7.json"
OUTPUT = ROOT / "PortalShopiProAddV5.10.7.qa-first-images.json"
STUB_JS = ROOT / "scripts" / "n8n-qa-first-image-stub.js"
ROUTE_JS = ROOT / "scripts" / "n8n-qa-first-route-after-vision.js"
COLLAPSE_JS = ROOT / "scripts" / "n8n-single-listing-collapse.js"


def new_id() -> str:
    return str(uuid.uuid4())


def find_node(wf: dict, name: str) -> dict:
    for node in wf["nodes"]:
        if node.get("name") == name:
            return node
    raise KeyError(name)


def clone_sheet_update_image_columns(template_name: str, new_name: str, wf: dict) -> dict:
    template = find_node(wf, template_name)
    node = copy.deepcopy(template)
    node["id"] = new_id()
    node["name"] = new_name
    node["position"] = [node["position"][0] + 220, node["position"][1] + 80]

    cols = node["parameters"]["columns"]["value"]
    keep = {
        "SKU",
        "Product URL",
        "Generated Image URL",
        "Generated Front URL",
        "Image views status",
        "Generated Back URL",
        "Generated Material URL",
    }
    for key in list(cols.keys()):
        if key not in keep:
            del cols[key]

    cols["Image views status"] = (
        "={{ $('Resolve product image').item.json.image_views_status "
        "|| ($('Resolve product image').item.json.gateway_mannequin_views ? 'READY' : 'PHOTOROOM_FRONT') }}"
    )
    return node


def patch_update_sheet_qa_score(wf: dict) -> None:
    node = find_node(wf, "Update sheet QA score")
    cols = node["parameters"]["columns"]["value"]
    cols["Generated Image URL"] = ""
    cols["Generated Front URL"] = ""
    cols["Generated Back URL"] = ""
    cols["Generated Material URL"] = ""
    cols["Image views status"] = "PENDING_QA"
    cols["Batch run"] = (
        "={{ (() => { const o = $('Check text overlap').item.json; "
        "if (o.overlap_fail) return $('Active product row').item.json['Batch run'] || ''; "
        "const q = JSON.parse($('AI QA score listing').item.json.output[0].content[0].text"
        ".replace(/```json|```/g, '').trim()); "
        "return q.quality_score >= 90 ? '' : ($('Active product row').item.json['Batch run'] || ''); })() }}"
    )


def patch_build_shopify_listing_fallback(wf: dict) -> None:
    """Pilot-only: Build Shopify can read listing from sheet if AI node missing (mis-route safety)."""
    node = find_node(wf, "Build Shopify product")
    code = node["parameters"]["jsCode"]
    needle = """const row = $('Active product row').first().json;
const aiRaw = $('AI write listing').first().json;
let listingText = aiRaw.output?.[0]?.content?.[0]?.text || aiRaw.text || '';
listingText = String(listingText).replace(/```json|```/g, '').trim();
let listing;
try {
  listing = JSON.parse(listingText);
} catch (e) {
  throw new Error(`Cannot parse AI listing for Shopify build: ${listingText.slice(0, 200)}`);
}"""
    replacement = """const row = $('Active product row').first().json;

function listingFromSheet() {
  const title = String(row.Title || row['Product title'] || '').trim();
  const body = String(row.Description || '').trim();
  if (!title && !body) return null;
  const html = body.includes('<') ? body : (body ? `<p>${body}</p>` : '');
  return {
    title,
    description_html: html,
    tags: String(row.Tags || row.tags || '').trim(),
    seo_title: String(row['SEO title'] || title).slice(0, 60),
    meta_description: String(row['SEO description'] || '').slice(0, 160),
    image_alt_text: String(row['Image alt text'] || title).trim(),
    collection: String(row.Collection || row['Product category'] || '').trim(),
  };
}

let aiRaw = null;
try {
  aiRaw = $('AI write listing').first().json;
} catch {
  aiRaw = null;
}
let listingText = aiRaw?.output?.[0]?.content?.[0]?.text || aiRaw?.text || '';
listingText = String(listingText).replace(/```json|```/g, '').trim();
let listing;
if (!listingText) {
  listing = listingFromSheet();
  if (!listing) {
    throw new Error(
      "Build Shopify product: AI write listing did not run and sheet has no Title/Description",
    );
  }
} else {
  try {
    listing = JSON.parse(listingText);
  } catch (e) {
    listing = listingFromSheet();
    if (!listing) {
      throw new Error(`Cannot parse AI listing for Shopify build: ${listingText.slice(0, 200)}`);
    }
  }
}"""
    if needle not in code:
        raise RuntimeError("Build Shopify product: expected default listing tail")
    node["parameters"]["jsCode"] = code.replace(needle, replacement)


def patch_overlap_single_item(wf: dict) -> None:
    """One listing QA per run — avoid parallel sheet writes (pass then fail race)."""
    node = find_node(wf, "Check text overlap")
    node["parameters"]["mode"] = "runOnceForAllItems"


def patch_active_product_row_post_qa_reread(wf: dict) -> None:
    """After QA pass, Re-read sheet row → Active product row must see PASS + listing on sheet."""
    node = find_node(wf, "Active product row")
    code = node["parameters"]["jsCode"]
    needle = "const resolvedImage = pickImageUrl(merged);"
    injection = """try {
  const postQaSheet = $('Re-read sheet row').first().json;
  merged = overlaySheetFormulas(merged, postQaSheet);
  const qaCols = [
    'QA Status',
    'AI Score',
    'Title',
    'Description',
    'Tags',
    'SEO title',
    'SEO description',
    'Image alt text',
    'Source Title',
    'Source Description',
    'Overlap Status',
    'Batch run',
    'Image views status',
  ];
  for (const key of qaCols) {
    const v = postQaSheet[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') merged[key] = v;
  }
} catch { /* listing phase — Re-read sheet row after QA did not run */ }

const resolvedImage = pickImageUrl(merged);"""
    if needle not in code:
        raise RuntimeError("Active product row: expected pickImageUrl anchor")
    node["parameters"]["jsCode"] = code.replace(needle, injection)


def patch_merge_refreshed_lookup(wf: dict, reread_after_images: str) -> None:
    node = find_node(wf, "Merge refreshed lookup")
    code = node["parameters"]["jsCode"]
    needle = "const fresh = $('Re-read sheet row').first().json;"
    replacement = f"""let fresh;
try {{
  fresh = $('{reread_after_images}').first().json;
}} catch {{
  fresh = $('Re-read sheet row').first().json;
}}"""
    if needle not in code:
        raise RuntimeError("Merge refreshed lookup: expected Re-read sheet row reference")
    node["parameters"]["jsCode"] = code.replace(needle, replacement)


def connect(conns: dict, src: str, dst: str, output_index: int = 0, input_index: int = 0) -> None:
    conns.setdefault(src, {"main": []})
    mains = conns[src]["main"]
    while len(mains) <= output_index:
        mains.append([])
    mains[output_index] = [{"node": dst, "type": "main", "index": input_index}]


def clone_sheet_node(wf: dict, template_name: str, new_name: str) -> dict:
    template = find_node(wf, template_name)
    node = copy.deepcopy(template)
    node["id"] = new_id()
    node["name"] = new_name
    node["position"] = [node["position"][0] + 180, node["position"][1]]
    return node


def main() -> None:
    wf = json.loads(SOURCE.read_text(encoding="utf-8"))
    wf["name"] = "PortalShopiProAddV5.10.7.qa-first-images (pilot)"
    wf["id"] = new_id()

    stub_js = STUB_JS.read_text(encoding="utf-8")
    stub_node = {
        "parameters": {"jsCode": stub_js},
        "type": "n8n-nodes-base.code",
        "typeVersion": 2,
        "position": [-1080, 0],
        "id": new_id(),
        "name": "QA-first scrape image stub",
    }

    reread_after = clone_sheet_node(wf, "Re-read sheet row", "Re-read sheet row after QA images")
    update_images = clone_sheet_update_image_columns(
        "Update sheet QA score", "Update sheet post-QA image URLs", wf
    )

    route_code = {
        "parameters": {
            "jsCode": ROUTE_JS.read_text(encoding="utf-8"),
            "mode": "runOnceForAllItems",
        },
        "type": "n8n-nodes-base.code",
        "typeVersion": 2,
        "position": [-740, 0],
        "id": new_id(),
        "name": "QA-first route after vision",
    }

    limit_listing = {
        "parameters": {"maxItems": 1, "keep": "firstItems"},
        "type": "n8n-nodes-base.limit",
        "typeVersion": 1,
        "position": [-520, -80],
        "id": new_id(),
        "name": "Single listing item",
    }

    collapse_listing = {
        "parameters": {
            "jsCode": COLLAPSE_JS.read_text(encoding="utf-8"),
            "mode": "runOnceForAllItems",
        },
        "type": "n8n-nodes-base.code",
        "typeVersion": 2,
        "position": [-460, -80],
        "id": new_id(),
        "name": "Collapse listing items",
    }

    stub_route_if = {
        "parameters": {
            "conditions": {
                "options": {
                    "caseSensitive": True,
                    "leftValue": "",
                    "typeValidation": "loose",
                    "version": 3,
                },
                "conditions": [
                    {
                        "id": "qa-first-stub-copy",
                        "leftValue": "={{ $json.qa_first_copy_phase === true }}",
                        "rightValue": "",
                        "operator": {"type": "boolean", "operation": "true", "singleValue": True},
                    }
                ],
                "combinator": "and",
            },
            "looseTypeValidation": True,
            "options": {},
        },
        "type": "n8n-nodes-base.if",
        "typeVersion": 2.3,
        "position": [-980, 0],
        "id": new_id(),
        "name": "QA-first listing copy only?",
    }

    route_if = {
        "parameters": {
            "conditions": {
                "options": {
                    "caseSensitive": True,
                    "leftValue": "",
                    "typeValidation": "loose",
                    "version": 3,
                },
                "conditions": [
                    {
                        "id": "qa-first-copy",
                        "leftValue": "={{ $json.qa_first_route_listing === true }}",
                        "rightValue": "",
                        "operator": {"type": "boolean", "operation": "true", "singleValue": True},
                    }
                ],
                "combinator": "and",
            },
            "looseTypeValidation": True,
            "options": {},
        },
        "type": "n8n-nodes-base.if",
        "typeVersion": 2.3,
        "position": [-620, 0],
        "id": new_id(),
        "name": "QA-first copy phase?",
    }

    sticky = {
        "parameters": {
            "content": "## QA-first images (pilot)\n\n"
            "**Import this workflow in n8n** — do not replace production `PortalShopiProAddV5.10.7` until validated.\n\n"
            "1. **Copy/QA first** — scrape → **Active product row** → listing vision → AI write → overlap → QA (no Photoroom/mannequin).\n"
            "2. **On QA FAIL** — sheet updated; **no image spend**.\n"
            "3. **On QA PASS** — re-read row → **Active product row** → **Has product image?** (production Photoroom path) → mannequin → Shopify.\n"
            "Mannequin is **not** a parallel branch next to listing — it runs only after QA pass on the image pipeline.\n\n"
            "Portal UI messages stay unchanged until this pilot succeeds."
        },
        "type": "n8n-nodes-base.stickyNote",
        "typeVersion": 1,
        "position": [-1800, -400],
        "id": new_id(),
        "name": "QA-first pilot note",
    }

    wf["nodes"].extend(
        [
            stub_node,
            reread_after,
            update_images,
            route_code,
            stub_route_if,
            route_if,
            limit_listing,
            collapse_listing,
            sticky,
        ]
    )

    patch_update_sheet_qa_score(wf)
    patch_active_product_row_post_qa_reread(wf)
    patch_merge_refreshed_lookup(wf, "Re-read sheet row after QA images")
    patch_build_shopify_listing_fallback(wf)
    patch_overlap_single_item(wf)

    conns = wf["connections"]

    # Pre-QA listing vs post-QA images — same nodes, sequential phases (not parallel IF branches)
    connect(conns, "Active product row", "QA-first scrape image stub")
    connect(conns, "QA-first scrape image stub", "QA-first listing copy only?")
    connect(conns, "QA-first listing copy only?", "Download image for vision", output_index=0)
    connect(conns, "QA-first listing copy only?", "Has product image?", output_index=1)

    connect(conns, "Analyze image", "QA-first route after vision")
    connect(conns, "QA-first route after vision", "QA-first copy phase?")
    connect(conns, "QA-first copy phase?", "Single listing item", output_index=0)
    connect(conns, "Single listing item", "Collapse listing items")
    connect(conns, "Collapse listing items", "AI write listing")
    # Mannequin only after QA pass — vision on Photoroom path sets routeToListing false
    connect(conns, "QA-first copy phase?", "Build mannequin view jobs", output_index=1)

    # Post-QA pass: refresh Active row from sheet, then production image pipeline
    connect(conns, "Re-read sheet row", "Active product row")
    connect(conns, "Resolve product image", "Update sheet post-QA image URLs")
    connect(conns, "Update sheet post-QA image URLs", "Re-read sheet row after QA images")
    connect(conns, "Re-read sheet row after QA images", "Merge refreshed lookup")

    OUTPUT.write_text(json.dumps(wf, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Wrote {OUTPUT.relative_to(ROOT)} ({OUTPUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()