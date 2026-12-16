"""Sync the single-source-of-truth built-in glossary to the browser extension."""

from __future__ import annotations

import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data" / "builtin_glossary.json"
DST = ROOT / "extension" / "data" / "builtin_glossary.json"


def main() -> None:
    data = json.loads(SRC.read_text(encoding="utf-8"))
    if not isinstance(data, list):
        raise ValueError("builtin_glossary.json must be a JSON array")

    # Validate uniqueness (case-insensitive)
    seen: set[str] = set()
    deduped = []
    for item in data:
        term = str(item.get("term", "")).strip()
        if not term:
            continue
        key = term.lower()
        if key in seen:
            continue
        seen.add(key)
        deduped.append(item)

    if len(deduped) != len(data):
        SRC.write_text(json.dumps(deduped, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    DST.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(SRC, DST)
    print(f"Synced {len(deduped)} glossary entries -> {DST}")


if __name__ == "__main__":
    main()
