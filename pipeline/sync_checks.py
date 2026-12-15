#!/usr/bin/env python3
"""
Write the `check` objects in data.js from pipeline/verified_pyqs.json.

data.js never holds a hand-written check: every node whose id has a verified record gets
that record's check, and every other node's check is removed.

Usage:
    python3 pipeline/sync_checks.py           # rewrite data.js
    python3 pipeline/sync_checks.py --check   # exit 1 if data.js is out of sync (for CI)
"""
import json
import re
import sys
from pathlib import Path

from ingest_pyq import DEFAULT_SRC, compile_checks

DATA_JS = Path(__file__).resolve().parent.parent / "data.js"


def find_block(text: str, start: int) -> int:
    """Index just past the brace that closes the '{' at text[start]."""
    depth, i, in_str = 0, start, None
    while i < len(text):
        ch = text[i]
        if in_str:
            if ch == "\\":
                i += 1
            elif ch == in_str:
                in_str = None
        elif ch in "\"'`":
            in_str = ch
        elif ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                return i + 1
        i += 1
    raise ValueError("unbalanced braces in data.js")


def render_check(chk: dict, indent: str) -> str:
    inner = indent + "  "
    opts = ",\n".join(f"{inner}  {json.dumps(o, ensure_ascii=False)}" for o in chk["options"])
    return (
        "check: {\n"
        f"{inner}source: {json.dumps(chk['source'], ensure_ascii=False)},\n"
        f"{inner}go: {chk['go']},\n"
        f"{inner}q: {json.dumps(chk['q'], ensure_ascii=False)},\n"
        f"{inner}options: [\n{opts}\n{inner}],\n"
        f"{inner}answer: {chk['answer']},\n"
        f"{inner}why: {json.dumps(chk['why'], ensure_ascii=False)}\n"
        f"{indent}}}"
    )


def sync(text: str, checks: dict) -> tuple[str, list[str]]:
    node_re = re.compile(r'^(\s*)id: "([^"]+)",\n', re.M)
    out, pos, missing = [], 0, set(checks)
    for m in node_re.finditer(text):
        if m.start() < pos:
            continue
        indent, node_id = m.group(1), m.group(2)
        nxt = node_re.search(text, m.end())
        limit = nxt.start() if nxt else len(text)
        cm = re.compile(r"^" + re.escape(indent) + r"check: \{", re.M).search(text, m.end(), limit)
        if node_id in checks:
            missing.discard(node_id)
            new = render_check(checks[node_id], indent)
            if cm:
                end = find_block(text, cm.end() - 1)
                out.append(text[pos:cm.start() + len(indent)])
                out.append(new)
                pos = end
            else:  # insert after the note/q/term lines that precede children
                anchor = re.compile(r"^" + re.escape(indent) + r"(a: \[|\}\s*,?\s*$)", re.M).search(text, m.end())
                ins = anchor.start() if anchor else limit
                out.append(text[pos:ins])
                out.append(f"{indent}{new},\n")
                pos = ins
        elif cm:
            end = find_block(text, cm.end() - 1)
            if text[end:end + 1] == ",":
                end += 1
            out.append(text[pos:cm.start()])
            pos = end + (1 if text[end:end + 1] == "\n" else 0)
    out.append(text[pos:])
    return "".join(out), sorted(missing)


if __name__ == "__main__":
    checks = compile_checks(json.loads(DEFAULT_SRC.read_text(encoding="utf-8")))
    original = DATA_JS.read_text(encoding="utf-8")
    updated, missing = sync(original, checks)
    if missing:
        print(f"No node in data.js has id(s): {', '.join(missing)}", file=sys.stderr)
        sys.exit(1)
    if "--check" in sys.argv:
        if updated != original:
            print("data.js checks are out of sync with pipeline/verified_pyqs.json. Run: python3 pipeline/sync_checks.py", file=sys.stderr)
            sys.exit(1)
        print(f"data.js in sync: {len(checks)} verified check(s).")
    else:
        DATA_JS.write_text(updated, encoding="utf-8")
        print(f"data.js updated: {len(checks)} verified check(s); unverified checks removed.")
