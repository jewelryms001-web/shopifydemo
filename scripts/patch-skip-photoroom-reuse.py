#!/usr/bin/env python3
"""Skip Photoroom + ImgBB when Generated Image URL already exists (QA retry saves credits)."""
import json
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKFLOW = ROOT / "ShopifyProductAdd.V2.json"

SKIP_BLOCK = """
function isReusableImgbbUrl(url) {
  const u = String(url || '').trim();
  return /^https?:\\/\\//i.test(u) && (/\\bibb\\.co\\b/i.test(u) || /\\bimgbb\\.com\\b/i.test(u));
}

const generatedImage = String(merged['Generated Image URL'] || '').trim();
const qaStatus = String(merged['QA Status'] || '').trim().toUpperCase();
const aiScore = Number(merged['AI Score'] || 0);
const shopifyProductUrl = String(merged['Shopify Product URL'] || '').trim();
const qaRetry = ['FAIL', 'FAIL_COPY', 'RETRY', ''].includes(qaStatus) || aiScore < 90;

merged.skip_photoroom = Boolean(
  isReusableImgbbUrl(generatedImage) &&
  merged.has_valid_image &&
  qaRetry &&
  !shopifyProductUrl
);
merged.reused_generated_image_url = merged.skip_photoroom ? generatedImage : '';
"""

REUSE_IMGBB_JS = r"""const row = $('Active product row').first().json;
const url = String(row.reused_generated_image_url || row['Generated Image URL'] || '').trim();
if (!url) {
  throw new Error('Reuse ImgBB image: no Generated Image URL on sheet row');
}
return [{
  json: {
    reused_photoroom: true,
    data: {
      image: { url },
      url,
      display_url: url,
    },
  },
}];
"""

RESOLVE_IMAGE_JS = r"""let payload = null;
let reused = false;

try {
  const uploaded = $('Upload to ImgBB').first().json;
  if (uploaded?.data) {
    payload = uploaded;
    reused = Boolean(uploaded.reused_photoroom);
  }
} catch {
  /* fresh Photoroom path did not run */
}

if (!payload) {
  const cached = $('Reuse ImgBB image').first().json;
  payload = cached;
  reused = true;
}

const data = payload.data || {};
const url = data.image?.url || data.url || data.display_url || '';
if (!url) {
  throw new Error('Resolve product image: missing image URL after upload/reuse');
}

return [{
  json: {
    ...payload,
    reused_photoroom: reused,
    image_upload_url: url,
  },
}];
"""

REUSE_IF = {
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
                    "id": "skip-photoroom",
                    "leftValue": "={{ $json.skip_photoroom }}",
                    "rightValue": True,
                    "operator": {
                        "type": "boolean",
                        "operation": "true",
                        "singleValue": True,
                    },
                }
            ],
            "combinator": "and",
        },
        "looseTypeValidation": True,
        "options": {},
    },
    "type": "n8n-nodes-base.if",
    "typeVersion": 2.3,
    "position": [-1170, 120],
    "id": "f1a2b3c4-d5e6-7890-abcd-ef1234567891",
    "name": "Reuse Photoroom output?",
}


def node_by_name(nodes, name):
    return next(n for n in nodes if n.get("name") == name)


def ensure_nodes(data):
    names = {n["name"] for n in data["nodes"]}
    if "Reuse Photoroom output?" not in names:
        data["nodes"].append(REUSE_IF)
    if "Reuse ImgBB image" not in names:
        data["nodes"].append(
            {
                "parameters": {"jsCode": REUSE_IMGBB_JS},
                "type": "n8n-nodes-base.code",
                "typeVersion": 2,
                "position": [-990, 0],
                "id": str(uuid.uuid4()),
                "name": "Reuse ImgBB image",
            }
        )
    if "Resolve product image" not in names:
        data["nodes"].append(
            {
                "parameters": {"jsCode": RESOLVE_IMAGE_JS},
                "type": "n8n-nodes-base.code",
                "typeVersion": 2,
                "position": [-720, 0],
                "id": str(uuid.uuid4()),
                "name": "Resolve product image",
            }
        )


def patch_active_product_row(js: str) -> str:
    if "merged.skip_photoroom" in js:
        return js
    anchor = "merged.has_valid_image = Boolean(resolvedImage);"
    if anchor not in js:
        raise SystemExit("Active product row: could not find has_valid_image anchor")
    return js.replace(anchor, anchor + SKIP_BLOCK)


def patch_workflow_text(text: str, node_name: str = "") -> str:
    if node_name == "Resolve product image":
        return text
    return text.replace("$('Upload to ImgBB')", "$('Resolve product image')")


def patch_analyze_vision_fallback(js: str) -> str:
    if "Vision skipped (reused BG image)" in js:
        return js
    marker = "Verified from image analysis:\n{{ "
    if marker not in js:
        return js
    start = js.index(marker) + len(marker)
    end = js.index("}}\n\nScraped / sheet facts", start)
    new_expr = (
        "(() => { try { const a = $('Analyze image').item.json; "
        "return a.output?.[0]?.content?.[0]?.text || a.text || a.message?.content || JSON.stringify(a); "
        "} catch { return 'Vision skipped (reused BG image). Use sheet Title/Description + prompts only.'; } })()"
    )
    return js[:start] + new_expr + js[end:]


def main():
    data = json.loads(WORKFLOW.read_text())
    ensure_nodes(data)

    active = node_by_name(data["nodes"], "Active product row")
    active["parameters"]["jsCode"] = patch_active_product_row(active["parameters"]["jsCode"])

    for node in data["nodes"]:
        name = node.get("name", "")
        if node.get("type") == "n8n-nodes-base.code" and "jsCode" in node.get("parameters", {}):
            node["parameters"]["jsCode"] = patch_workflow_text(node["parameters"]["jsCode"], name)
        params = node.get("parameters", {})
        for key in ("url", "content", "value"):
            if isinstance(params.get(key), str):
                params[key] = patch_workflow_text(params[key], name)
        cols = params.get("columns", {}).get("value", {})
        if isinstance(cols, dict):
            for k, v in list(cols.items()):
                if isinstance(v, str):
                    cols[k] = patch_workflow_text(v, name)

    ai_write = node_by_name(data["nodes"], "AI write listing")
    for msg in ai_write["parameters"].get("messages", {}).get("values", []):
        if msg.get("role") == "user" and "content" in msg:
            msg["content"] = patch_analyze_vision_fallback(msg["content"])

    conns = data["connections"]
    conns["Has product image?"] = {
        "main": [
            [{"node": "Reuse Photoroom output?", "type": "main", "index": 0}],
            [{"node": "Prepare scrape blocked", "type": "main", "index": 0}],
        ]
    }
    conns["Reuse Photoroom output?"] = {
        "main": [
            [{"node": "Reuse ImgBB image", "type": "main", "index": 0}],
            [{"node": "Analyze image", "type": "main", "index": 0}],
        ]
    }
    conns["Reuse ImgBB image"] = {
        "main": [[{"node": "Resolve product image", "type": "main", "index": 0}]]
    }
    conns["Analyze image"] = {
        "main": [[{"node": "Remove background Photoroom", "type": "main", "index": 0}]]
    }
    conns["Upload to ImgBB"] = {
        "main": [[{"node": "Resolve product image", "type": "main", "index": 0}]]
    }
    conns["Resolve product image"] = {
        "main": [[{"node": "AI write listing", "type": "main", "index": 0}]]
    }
    # Remove old direct Upload → AI write if present
    if "AI write listing" in conns.get("Upload to ImgBB", {}).get("main", [[]])[0]:
        pass

    sticky = node_by_name(data["nodes"], "Sheet Input Data")
    if "Generated Image URL" not in sticky["parameters"]["content"]:
        sticky["parameters"]["content"] += (
            "\n\n**QA retry:** If **Generated Image URL** is filled (ImgBB), "
            "Photoroom + ImgBB are skipped — only AI copy re-runs."
        )

    WORKFLOW.write_text(json.dumps(data, indent=2) + "\n")
    print("Patched Photoroom reuse skip into", WORKFLOW)


if __name__ == "__main__":
    main()
