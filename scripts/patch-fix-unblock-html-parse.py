#!/usr/bin/env python3
"""Fix Browserless /unblock JSON response parsing so Lululemon images extract."""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

PARSE_HELPER = r"""
function parseBrowserlessHtml(raw) {
  function unwrap(payload) {
    if (payload === null || payload === undefined) return '';
    if (typeof payload === 'string') {
      const trimmed = payload.trim();
      if (!trimmed) return '';
      if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
        try { return unwrap(JSON.parse(trimmed)); } catch { return trimmed; }
      }
      return trimmed;
    }
    if (typeof payload === 'object') {
      if (typeof payload.content === 'string' && payload.content.trim()) return payload.content;
      if (typeof payload.data === 'string' && payload.data.trim()) return unwrap(payload.data);
      if (typeof payload.body === 'string' && payload.body.trim()) return unwrap(payload.body);
    }
    return '';
  }
  return unwrap(raw);
}
"""

WRAP_BROWSER_JS = PARSE_HELPER + r"""
const raw = $input.first().json;
const body = parseBrowserlessHtml(raw);
const route = $('Route scrape method').first().json;
return [{
  json: {
    data: body,
    body,
    scrape_method: 'browser',
    bot_protection_bypassed: body.length > 500 && !/access denied|checking your browser/i.test(body),
    browserless_parsed: body.length > 0 && !String(raw?.data || raw?.body || '').trim().startsWith('<'),
  },
  pairedItem: { item: 0 },
}];
"""

PREPARE_BODY_FIX = r"""
let body = SCRAPE.parseBrowserlessHtml(http.data ?? http.body ?? http.content ?? http);
if (!body) {
  body = http.data ?? http.body ?? '';
  if (typeof body !== 'string') {
    try { body = JSON.stringify(body); } catch { body = String(body); }
  }
}
"""

BROWSERLESS_BODY = (
    "={{ JSON.stringify({ "
    "url: $('Route scrape method').first().json.source_product_url "
    "|| $('Route scrape method').first().json['Product URL'], "
    "content: true, cookies: false, screenshot: false, browserWSEndpoint: false, "
    "gotoOptions: { waitUntil: 'networkidle2', timeout: 45000 } "
    "}) }}"
)


def main():
    subprocess.run([sys.executable, str(ROOT / "scripts" / "patch-production-scrape.py")], check=True)

    path = ROOT / "ShopifyProductAdd.V2.json"
    data = json.loads(path.read_text())

    for node in data["nodes"]:
        name = node.get("name")
        if name == "Wrap browser HTML":
            node["parameters"]["jsCode"] = WRAP_BROWSER_JS
        elif name == "Browserless fetch page":
            node["parameters"]["jsonBody"] = BROWSERLESS_BODY
            node["parameters"]["options"] = {
                "timeout": 90000,
                "response": {"response": {"responseFormat": "json"}},
            }
        elif name == "Prepare page for scrape":
            code = node["parameters"]["jsCode"]
            old = (
                "let body = http.data ?? http.body ?? '';\n\n"
                "if (typeof body !== 'string') {\n"
                "  try { body = JSON.stringify(body); } catch { body = String(body); }\n"
                "}"
            )
            if old in code:
                code = code.replace(old, PREPARE_BODY_FIX.strip() + "\n")
                node["parameters"]["jsCode"] = code
            elif "SCRAPE.parseBrowserlessHtml" not in code:
                print("WARN: Prepare page for scrape body block not found — re-run patch-production-scrape")

    path.write_text(json.dumps(data, indent=2) + "\n")
    print("Patched unblock HTML parsing in", path)


if __name__ == "__main__":
    main()
