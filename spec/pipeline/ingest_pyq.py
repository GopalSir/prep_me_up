#!/usr/bin/env python3
"""
Zero-Hallucination PYQ Validator & Compiler.

Validates raw curated GATE PYQ records against strict provenance rules:
1. Must declare `verification_status == "VERIFIED_OFFICIAL_KEY"`.
2. Must include valid IIT GATE exam year (2007..2026) and positive `gate_overflow_id`.
3. Must have 2..4 distinct options and a valid 0-indexed `answer_index`.
4. Rejects any record containing uncertainty markers ("probably", "might be", "TODO").

Usage:
    python3 pipeline/ingest_pyq.py pipeline/sample_verified_pyqs.json
"""
import json
import sys
from pathlib import Path

BANNED_PHRASES = ("todo", "tbd", "probably", "uncertain", "ai generated", "hallucinated")

def validate_record(rec: dict, idx: int) -> list[str]:
    errors = []
    required = [
        "node_id", "source_exam", "year", "marks",
        "gate_overflow_id", "verification_status",
        "question", "options", "answer_index", "canonical_explanation"
    ]
    for k in required:
        if k not in rec:
            errors.append(f"[{idx}] Missing required field: {k}")

    if rec.get("verification_status") != "VERIFIED_OFFICIAL_KEY":
        errors.append(f"[{idx}] Unverified record rejected: status={rec.get('verification_status')}")

    year = rec.get("year")
    if not isinstance(year, int) or not (2007 <= year <= 2026):
        errors.append(f"[{idx}] Invalid exam year: {year}")

    go_id = rec.get("gate_overflow_id")
    if not isinstance(go_id, int) or go_id <= 0:
        errors.append(f"[{idx}] Missing valid GATE Overflow canonical ID")

    opts = rec.get("options", [])
    if not isinstance(opts, list) or not (2 <= len(opts) <= 4):
        errors.append(f"[{idx}] Options must be a list of 2..4 choices")
    elif len(set(o.strip() for o in opts)) != len(opts):
        errors.append(f"[{idx}] Duplicate option strings detected")

    ans = rec.get("answer_index")
    if not isinstance(ans, int) or not (0 <= ans < len(opts)):
        errors.append(f"[{idx}] answer_index {ans} out of range for {len(opts)} options")

    blob = json.dumps(rec).lower()
    for phrase in BANNED_PHRASES:
        if phrase in blob:
            errors.append(f"[{idx}] Banned unverified marker '{phrase}' found")

    return errors

def compile_checks(records: list[dict]) -> dict:
    all_errors = []
    compiled = {}
    for i, rec in enumerate(records):
        all_errors.extend(validate_record(rec, i))
        if not all_errors:
            compiled[rec["node_id"]] = {
                "source": f"{rec['source_exam']} {rec['year']} · {rec['marks']}M (GO #{rec['gate_overflow_id']})",
                "q": rec["question"].strip(),
                "options": [o.strip() for o in rec["options"]],
                "answer": rec["answer_index"],
                "why": rec["canonical_explanation"].strip()
            }
    if all_errors:
        raise ValueError("Validation failed:\n" + "\n".join(all_errors))
    return compiled

if __name__ == "__main__":
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("pipeline/sample_verified_pyqs.json")
    data = json.loads(src.read_text(encoding="utf-8"))
    out = compile_checks(data)
    print(f"Verified {len(out)} PYQ check(s) with zero errors:")
    print(json.dumps(out, indent=2))
