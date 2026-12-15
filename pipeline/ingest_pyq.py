#!/usr/bin/env python3
"""
Zero-Hallucination PYQ Validator & Compiler.

Validates curated PYQ records against the provenance rules:
1. `verification_status` must be "VERIFIED_OFFICIAL_KEY".
2. Exam year must be 2007..2026 (official answer keys exist) and `gate_overflow_id` must be positive.
3. 2..4 distinct options and a valid 0-indexed `answer_index`.
4. Rejects records containing uncertainty markers ("probably", "TODO", ...).
5. `node_id` must be unique.

Usage:
    python3 pipeline/ingest_pyq.py                       # validates pipeline/verified_pyqs.json
    python3 pipeline/ingest_pyq.py path/to/records.json
"""
import json
import sys
from pathlib import Path

BANNED_PHRASES = ("todo", "tbd", "probably", "uncertain", "ai generated", "hallucinated")
EXAMS = {"GATE CSE", "GATE IT", "GATE DA", "ISRO CS"}
DEFAULT_SRC = Path(__file__).with_name("verified_pyqs.json")


def validate_record(rec: dict, idx: int) -> list[str]:
    errors = []
    required = [
        "node_id", "source_exam", "year", "marks",
        "gate_overflow_id", "verification_status",
        "question", "options", "answer_index", "canonical_explanation",
    ]
    for k in required:
        if k not in rec:
            errors.append(f"[{idx}] Missing required field: {k}")

    if rec.get("verification_status") != "VERIFIED_OFFICIAL_KEY":
        errors.append(f"[{idx}] Unverified record rejected: status={rec.get('verification_status')}")

    if rec.get("source_exam") not in EXAMS:
        errors.append(f"[{idx}] Unknown source_exam: {rec.get('source_exam')}")

    year = rec.get("year")
    if not isinstance(year, int) or not (2007 <= year <= 2026):
        errors.append(f"[{idx}] Invalid exam year: {year}")

    marks = rec.get("marks")
    if str(rec.get("source_exam", "")).startswith("GATE") and marks not in (1, 2):
        errors.append(f"[{idx}] GATE record needs marks 1 or 2, got {marks}")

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


def source_label(rec: dict) -> str:
    """Short label for the node pill, e.g. 'GATE CSE 2017-2 · Q7' or 'ISRO 2015 · Q35'."""
    exam = "ISRO" if rec["source_exam"] == "ISRO CS" else rec["source_exam"]
    label = f"{exam} {rec['year']}"
    paper_set = rec.get("paper_set", "")
    if paper_set.lower().startswith("set "):
        label += "-" + paper_set.split()[-1]
    if rec.get("question_no"):
        label += f" · Q{rec['question_no']}"
    return label


def compile_checks(records: list[dict]) -> dict:
    all_errors = []
    seen = set()
    for i, rec in enumerate(records):
        all_errors.extend(validate_record(rec, i))
        if rec.get("node_id") in seen:
            all_errors.append(f"[{i}] Duplicate node_id: {rec.get('node_id')}")
        seen.add(rec.get("node_id"))
    if all_errors:
        raise ValueError("Validation failed:\n" + "\n".join(all_errors))

    return {
        rec["node_id"]: {
            "source": source_label(rec),
            "go": rec["gate_overflow_id"],
            "q": rec["question"].strip(),
            "options": [o.strip() for o in rec["options"]],
            "answer": rec["answer_index"],
            "why": rec["canonical_explanation"].strip(),
        }
        for rec in records
    }


if __name__ == "__main__":
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_SRC
    data = json.loads(src.read_text(encoding="utf-8"))
    try:
        out = compile_checks(data)
    except ValueError as e:
        print(e, file=sys.stderr)
        sys.exit(1)
    print(f"Verified {len(out)} PYQ check(s) with zero errors:")
    print(json.dumps(out, indent=2, ensure_ascii=False))
