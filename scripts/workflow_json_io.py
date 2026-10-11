"""Read/write n8n workflow JSON preserving each file's Unicode vs \\u-escape style."""
from __future__ import annotations

import json
from pathlib import Path


def write_workflow(path: Path, data: object) -> None:
    raw = path.read_text(encoding="utf-8") if path.is_file() else ""
    ensure_ascii = raw.isascii() if raw else False
    path.write_text(
        json.dumps(data, indent=2, ensure_ascii=ensure_ascii) + "\n",
        encoding="utf-8",
    )
