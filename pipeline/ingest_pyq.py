#!/usr/bin/env python3
"""
Zero-Hallucination PYQ validator.

Checks every record in pipeline/questions.json:
1. Comes from a real paper: source_exam, year, marks and a source_url (examside or GATE Overflow).
2. Has a level (easy | medium | hard) and a type (MCQ | MSQ | NAT) with a well-formed answer:
   MCQ -> one option index, MSQ -> a list of option indices, NAT -> a number (+ tolerance).
3. 2..4 distinct options for MCQ/MSQ; none for NAT.
4. Exactly one question per (node_id, level). A topic in pipeline/graph.json has all three levels
   or none yet (pending, reported as a count); hub nodes marked "hub": true never have questions.
5. No uncertainty markers ("probably", "TODO", ...).

Usage:
    python3 pipeline/ingest_pyq.py              # validates pipeline/questions.json
    python3 pipeline/ingest_pyq.py other.json   # validates another record file (no coverage check)
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULT_SRC = HERE / "questions.json"
GRAPH = HERE / "graph.json"

BANNED_PHRASES = ("todo", "tbd", "probably", "uncertain", "ai generated", "hallucinated")
EXAMS = {"GATE CSE", "GATE IT", "GATE DA", "ISRO CS"}
LEVELS = ("easy", "medium", "hard")
TYPES = {"MCQ", "MSQ", "NAT"}
SOURCES = ("https://questions.examside.com/", "https://gateoverflow.in/")


def validate_record(rec: dict, i: int) -> list[str]:
    err = []
    at = f"[{i}] {rec.get('node_id')}/{rec.get('level')}"
    for k in ("node_id", "level", "source_exam", "year", "marks", "type", "question", "answer", "explanation", "source_url"):
        if k not in rec:
            err.append(f"{at}: missing {k}")
    if rec.get("level") not in LEVELS:
        err.append(f"{at}: level must be one of {LEVELS}")
    if rec.get("source_exam") not in EXAMS:
        err.append(f"{at}: unknown source_exam {rec.get('source_exam')}")
    if not isinstance(rec.get("year"), int) or not 1987 <= rec["year"] <= 2026:
        err.append(f"{at}: invalid year {rec.get('year')}")
    if str(rec.get("source_exam", "")).startswith("GATE") and rec.get("marks") not in (1, 2):
        err.append(f"{at}: GATE marks must be 1 or 2")
    if not str(rec.get("source_url", "")).startswith(SOURCES):
        err.append(f"{at}: source_url must point to examside or GATE Overflow")
    if "gate_overflow_id" in rec and (not isinstance(rec["gate_overflow_id"], int) or rec["gate_overflow_id"] <= 0):
        err.append(f"{at}: gate_overflow_id must be a positive integer")

    t, ans, opts = rec.get("type"), rec.get("answer"), rec.get("options")
    if t not in TYPES:
        err.append(f"{at}: type must be MCQ, MSQ or NAT")
    elif t == "NAT":
        if opts is not None:
            err.append(f"{at}: NAT questions have no options")
        if not isinstance(ans, (int, float)) or isinstance(ans, bool):
            err.append(f"{at}: NAT answer must be a number")
        if not isinstance(rec.get("tolerance", 0), (int, float)):
            err.append(f"{at}: tolerance must be a number")
    else:
        if not isinstance(opts, list) or not 2 <= len(opts) <= 4:
            err.append(f"{at}: needs 2..4 options")
        elif len({o.strip() for o in opts}) != len(opts):
            err.append(f"{at}: duplicate options")
        n = len(opts or [])
        if t == "MCQ" and not (isinstance(ans, int) and 0 <= ans < n):
            err.append(f"{at}: MCQ answer must be an option index < {n}")
        if t == "MSQ" and not (isinstance(ans, list) and ans and len(set(ans)) == len(ans)
                               and all(isinstance(a, int) and 0 <= a < n for a in ans)):
            err.append(f"{at}: MSQ answer must be a list of distinct option indices")

    blob = json.dumps(rec).lower()
    for phrase in BANNED_PHRASES:
        if phrase in blob:
            err.append(f"{at}: banned marker '{phrase}'")
    return err


def graph_ids() -> list[str]:
    """Ids of every node that needs questions (hub nodes, like the GATE CSE 2026 root, have none)."""
    ids = []
    def walk(n):
        if not n.get("hub"):
            ids.append(n["id"])
        for c in n.get("a", []):
            walk(c)
    walk(json.loads(GRAPH.read_text(encoding="utf-8"))["root"])
    return ids


def validate(records: list[dict], check_coverage: bool = True) -> list[str]:
    errors, seen = [], {}
    for i, rec in enumerate(records):
        errors.extend(validate_record(rec, i))
        k = (rec.get("node_id"), rec.get("level"))
        if k in seen:
            errors.append(f"[{i}] duplicate {k} (also record {seen[k]})")
        seen[k] = i
    if check_coverage:
        ids = graph_ids()
        for node in ids:
            have = [lvl for lvl in LEVELS if (node, lvl) in seen]
            if have and len(have) < len(LEVELS):  # a topic has all three questions or none yet
                errors.extend(f"node {node} has no {lvl} question" for lvl in LEVELS if lvl not in have)
        for node, _ in seen:
            if node not in ids:
                errors.append(f"question for unknown node {node}")
    return errors


if __name__ == "__main__":
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_SRC
    records = json.loads(src.read_text(encoding="utf-8"))
    errors = validate(records, check_coverage=(src.resolve() == DEFAULT_SRC))
    if errors:
        print("Validation failed:\n" + "\n".join(errors), file=sys.stderr)
        sys.exit(1)
    print(f"{len(records)} question record(s) valid.")
    if src.resolve() == DEFAULT_SRC:
        filled = {r["node_id"] for r in records}
        pending = [n for n in graph_ids() if n not in filled]
        print(f"{len(graph_ids()) - len(pending)} topics have questions; {len(pending)} are still pending.")
