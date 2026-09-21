#!/usr/bin/env python3
"""Upload ShopifyProductAdd.V2.json to n8n via REST API (CI or local)."""
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKFLOW_FILE = ROOT / "ShopifyProductAdd.V2.json"


def main() -> int:
    base = os.environ.get("N8N_BASE_URL", "").rstrip("/")
    api_key = os.environ.get("N8N_API_KEY", "")
    workflow_id = os.environ.get("N8N_WORKFLOW_ID", "")
    if not base or not api_key or not workflow_id:
        print("Set N8N_BASE_URL, N8N_API_KEY, N8N_WORKFLOW_ID", file=sys.stderr)
        return 1

    payload = json.loads(WORKFLOW_FILE.read_text())
    # n8n PUT expects workflow object; strip read-only fields if present
    for key in ("id", "createdAt", "updatedAt", "versionId", "shared", "meta"):
        payload.pop(key, None)
    payload["id"] = workflow_id

    url = f"{base}/api/v1/workflows/{workflow_id}"
    body = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=body,
        method="PUT",
        headers={
            "Content-Type": "application/json",
            "X-N8N-API-KEY": api_key,
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            print(f"n8n workflow updated: HTTP {resp.status}")
    except urllib.error.HTTPError as e:
        print(e.read().decode(), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
