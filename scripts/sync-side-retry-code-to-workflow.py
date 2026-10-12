#!/usr/bin/env python3
"""Inject side-retry Code node scripts into both workflow JSON files."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS = ROOT / "scripts"
WORKFLOWS = [ROOT / "ShopifyProductAdd.V2.json", ROOT / "PortalShopiProAddV5.10.7.json"]

NODE_FILES = {
    "Prepare side retry": "n8n-prepare-side-retry.js",
    "Pick side for angle check": "n8n-pick-side-for-angle-check.js",
    "Release stamped views": "n8n-release-stamped-views.js",
    "Apply side result": "n8n-apply-side-result.js",
    "Normalize side retry": "n8n-normalize-side-retry.js",
}


def main() -> None:
    for wf_path in WORKFLOWS:
        data = json.loads(wf_path.read_text(encoding="utf-8"))
        for node in data["nodes"]:
            name = node.get("name")
            if name not in NODE_FILES:
                continue
            js_path = SCRIPTS / NODE_FILES[name]
            node["parameters"]["jsCode"] = js_path.read_text(encoding="utf-8")
            print(f"Updated {name} in {wf_path.name}")
        wf_path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
