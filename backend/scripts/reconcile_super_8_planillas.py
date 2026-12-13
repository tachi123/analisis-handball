"""Bind the analyst-supplied Super 8 bracket evidence to local official PDFs."""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

from app.services.femebal_planilla_reconciliation_service import canonical_json, sha256_json


def _document(path: Path) -> dict:
    value = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(value, dict):
        raise ValueError(f"Expected JSON object: {path}")
    return value


def _field(record: dict, name: str):
    return record.get("fields", {}).get(name, {}).get("value")


def main() -> int:
    parser = argparse.ArgumentParser(description="Reconcile the reviewed Super 8 PDFs with supplied bracket evidence")
    parser.add_argument("--manifest", required=True, type=Path)
    parser.add_argument("--fixture", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    try:
        manifest, fixture = _document(args.manifest), _document(args.fixture)
        entries = [entry for round_ in fixture["rounds"] for entry in round_["entries"] if entry["kind"] == "match" and entry.get("result")]
        by_score = {(entry["result"]["home"], entry["result"]["away"]): entry for entry in entries}
        links = []
        for record in manifest.get("records", []):
            scores = (_field(record, "home_score"), _field(record, "away_score"))
            entry = by_score.get(scores)
            if entry is None:
                raise ValueError(f"No unique bracket fixture for {record.get('source_path')}")
            links.append({
                "source_path": record["source_path"], "sha256": record["sha256"],
                "page_count": record["page_count"], "size": record.get("size"),
                "fixture_key": entry["fixture_key"], "match_method": "analyst_supplied_official_bracket_and_exact_local_sheet",
            })
        if len(links) != 6 or len({link["fixture_key"] for link in links}) != 6:
            raise ValueError("Expected exactly six unique played Super 8 fixtures")
        result = {
            "schema_version": 1,
            "source_stage": "super-8-permanencia-2026",
            "manifest_sha256": sha256_json(manifest),
            "fixture_sha256": sha256_json(fixture),
            "match_method": "analyst_supplied_official_bracket_and_exact_local_sheet",
            "links": sorted(links, key=lambda item: item["fixture_key"]),
            "unmatched": [],
            "counts": {"local_records": len(links), "linked": len(links), "unmatched": 0},
        }
        args.output.write_text(canonical_json(result), encoding="utf-8")
    except (OSError, ValueError, json.JSONDecodeError) as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    print(f"linked={len(links)} -> {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
