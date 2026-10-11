#!/usr/bin/env python3
"""Inject PromptLibrary into Active product row — resolve Prompt ID when Prompt * columns are empty."""
from __future__ import annotations

import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CSV_PATH = ROOT / "sheet-prompt-library.csv"
WORKFLOWS = [ROOT / "ShopifyProductAdd.V2.json", ROOT / "PortalShopiProAddV5.10.7.json"]

MARKER = "// Per-field AI prompts (optional sheet columns override defaults)"

RESOLVE_BLOCK_START = "const PROMPT_LIBRARY = "


def load_prompt_library() -> list[dict[str, str]]:
    rows: list[dict[str, str]] = []
    with CSV_PATH.open(encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            pid = (row.get("prompt_id") or "").strip()
            if not pid:
                continue
            clean: dict[str, str] = {}
            for k, v in row.items():
                if k is None:
                    continue
                if isinstance(v, list):
                    v = v[0] if v else ""
                clean[str(k)] = str(v or "").strip()
            rows.append(clean)
    if not rows:
        raise SystemExit(f"No prompts in {CSV_PATH}")
    return rows


def build_injected_js(library: list[dict[str, str]]) -> str:
    lib_json = json.dumps(library, ensure_ascii=False, indent=2)
    return f"""const PROMPT_LIBRARY = {lib_json};

function resolvePromptFieldsFromLibrary(row) {{
  const pid = String(row['Prompt ID'] || '').trim();
  if (!pid) return row;
  if (String(row['Prompt Title'] || '').trim()) return row;
  const entry =
    PROMPT_LIBRARY.find((p) => p.prompt_id === pid) ||
    PROMPT_LIBRARY.find((p) => p.prompt_id === 'generic-fashion-qa90') ||
    PROMPT_LIBRARY.find((p) => p.prompt_id === 'default');
  if (!entry) return row;
  const out = {{ ...row }};
  const cols = [
    ['Prompt Title', 'Prompt Title'],
    ['Prompt Description', 'Prompt Description'],
    ['Prompt Tags', 'Prompt Tags'],
    ['Prompt SEO title', 'Prompt SEO title'],
    ['Prompt SEO description', 'Prompt SEO description'],
    ['Prompt Image alt', 'Prompt Image alt'],
    ['Prompt Category', 'Prompt Category'],
  ];
  for (const [col, key] of cols) {{
    const v = String(entry[key] || '').trim();
    if (v) out[col] = v;
  }}
  return out;
}}

merged = resolvePromptFieldsFromLibrary(merged);

{MARKER}"""


def strip_old_injection(js: str) -> str:
    if RESOLVE_BLOCK_START not in js:
        return js
    start = js.find(RESOLVE_BLOCK_START)
    end = js.find(MARKER, start)
    if end < 0:
        raise ValueError("PROMPT_LIBRARY block found but marker missing")
    return js[:start] + js[end:]


def patch_active_row_js(js: str, library: list[dict[str, str]]) -> str:
    js = strip_old_injection(js)
    if MARKER not in js:
        raise ValueError(f"Active product row missing marker: {MARKER}")
    injected = build_injected_js(library)
    return js.replace(MARKER, injected, 1)


def main() -> None:
    library = load_prompt_library()
    for wf_path in WORKFLOWS:
        data = json.loads(wf_path.read_text(encoding="utf-8"))
        active = next(n for n in data["nodes"] if n.get("name") == "Active product row")
        js = active["parameters"]["jsCode"]
        active["parameters"]["jsCode"] = patch_active_row_js(js, library)
        wf_path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"Patched PromptLibrary resolve in {wf_path.name} ({len(library)} presets)")


if __name__ == "__main__":
    main()
