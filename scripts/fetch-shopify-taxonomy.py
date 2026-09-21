#!/usr/bin/env python3
"""
Search Shopify Admin GraphQL taxonomy and update lookup/shopify-taxonomy-gids.json.

Requires (do not commit):
  export SHOPIFY_STORE=8kqexi-2j.myshopify.com
  export SHOPIFY_ADMIN_TOKEN=shpat_...

Docs: https://shopify.dev/docs/api/admin-graphql/latest/queries/taxonomy

Examples:
  python3 scripts/fetch-shopify-taxonomy.py jeans pants "t-shirt" hoodie dress
  python3 scripts/fetch-shopify-taxonomy.py --list-defaults
  python3 scripts/fetch-shopify-taxonomy.py jeans --pick Jeans
"""
import json
import os
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MAP_PATH = ROOT / "lookup" / "shopify-taxonomy-gids.json"
API_VERSION = os.environ.get("SHOPIFY_API_VERSION", "2025-01")

QUERY = """
query TaxonomySearch($search: String!) {
  taxonomy {
    categories(first: 50, search: $search) {
      edges {
        node {
          id
          name
          fullName
          isLeaf
        }
      }
    }
  }
}
"""

DEFAULT_SEARCHES = [
    "jeans",
    "pants",
    "trousers",
    "t-shirt",
    "shirt",
    "dress",
    "jacket",
    "coat",
    "hoodie",
    "sneakers",
    "shoes",
    "handbag",
]


def to_short_id(gid: str) -> str:
    gid = str(gid or "").strip()
    m = re.search(r"TaxonomyCategory/(.+)$", gid)
    if m:
        return m.group(1)
    return gid.replace("gid://shopify/TaxonomyCategory/", "")


def to_full_gid(short_or_full: str) -> str:
    s = str(short_or_full or "").strip()
    if s.startswith("gid://"):
        return s
    return f"gid://shopify/TaxonomyCategory/{s}"


def graphql(search: str) -> list[dict]:
    store = os.environ.get("SHOPIFY_STORE", "").strip().replace("https://", "").rstrip("/")
    token = os.environ.get("SHOPIFY_ADMIN_TOKEN", "").strip()
    if not store or not token:
        print(
            "Set SHOPIFY_STORE and SHOPIFY_ADMIN_TOKEN in the environment.\n"
            "Create a custom app in Shopify Admin → Settings → Apps → Develop apps.",
            file=sys.stderr,
        )
        sys.exit(1)

    url = f"https://{store}/admin/api/{API_VERSION}/graphql.json"
    body = json.dumps({"query": QUERY, "variables": {"search": search}}).encode()
    req = urllib.request.Request(
        url,
        data=body,
        method="POST",
        headers={"Content-Type": "application/json", "X-Shopify-Access-Token": token},
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            payload = json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        print(e.read().decode(), file=sys.stderr)
        sys.exit(1)

    if payload.get("errors"):
        print(json.dumps(payload["errors"], indent=2), file=sys.stderr)
        sys.exit(1)

    edges = payload.get("data", {}).get("taxonomy", {}).get("categories", {}).get("edges", [])
    return [e["node"] for e in edges if e.get("node")]


def load_map() -> dict:
    if MAP_PATH.exists():
        return json.loads(MAP_PATH.read_text())
    return {"keywords": {}, "constants": {}, "discovered": {}}


def save_map(data: dict) -> None:
    MAP_PATH.parent.mkdir(parents=True, exist_ok=True)
    MAP_PATH.write_text(json.dumps(data, indent=2) + "\n")
    print(f"Wrote {MAP_PATH}")


def main() -> None:
    args = sys.argv[1:]
    pick_name: str | None = None
    if "--pick" in args:
        i = args.index("--pick")
        pick_name = args[i + 1]
        args = args[:i] + args[i + 2 :]

    if "--list-defaults" in args:
        for t in DEFAULT_SEARCHES:
            print(t)
        return

    terms = args or DEFAULT_SEARCHES
    data = load_map()
    data.setdefault("discovered", {})

    for term in terms:
        nodes = graphql(term)
        print(f"\n=== search: {term!r} ({len(nodes)} results) ===")
        for n in nodes:
            short = to_short_id(n.get("id", ""))
            leaf = "leaf" if n.get("isLeaf") else "parent"
            print(f"  {short:16} {leaf:6} {n.get('name')} — {n.get('fullName')}")

        data["discovered"][term] = [
            {
                "id": to_short_id(n.get("id", "")),
                "name": n.get("name"),
                "fullName": n.get("fullName"),
                "isLeaf": n.get("isLeaf"),
            }
            for n in nodes
        ]

        if pick_name:
            key = term.lower().replace(" ", "-")
            match = next(
                (n for n in nodes if str(n.get("name", "")).lower() == pick_name.lower()),
                None,
            )
            if not match and nodes:
                match = next((n for n in nodes if n.get("isLeaf")), nodes[0])
            if match:
                data["keywords"][key] = to_short_id(match["id"])
                print(f"  → mapped keywords.{key} = {data['keywords'][key]}")

    save_map(data)
    print("\nNext: python3 scripts/sync-taxonomy-gids-to-org.py && python3 scripts/sync-org-to-workflow.py")


if __name__ == "__main__":
    main()
