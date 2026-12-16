#!/usr/bin/env python3
"""
Validator for Concept Check and Trap Check questions (pipeline/checks/*.json).

These are our own questions, not past-year papers, and the app labels them so. Every non-hub node in
pipeline/graph.json gets exactly one "concept" question (a fact or definition) and one "trap" question
(an edge case, a comparison or a common confusion). Both must be answerable in the head in 15-30
seconds on a phone: no pen-and-paper working, at most quick mental arithmetic.

Record:
  { "node_id": str, "tier": "concept" | "trap", "type": "MCQ" | "MSQ" | "NAT",
    "question": str, "options": [4 str] (MCQ/MSQ only), "answer": int | [int] | number,
    "tolerance": number (NAT only, optional), "explanation": str }
  MCQ answer = index of the one correct option (0-3). MSQ answer = sorted list of correct indices.
  NAT answer = a number.

Usage:
  python3 pipeline/checks.py                       # validate every file, report coverage
  python3 pipeline/checks.py --nodes ID [ID ...]   # print the node subtree(s) a writer must cover
  python3 pipeline/checks.py file FILE ROOT_ID...  # validate one file and its coverage of the given subtrees
  python3 pipeline/checks.py blind FILE            # questions without answers, for an independent solver
  python3 pipeline/checks.py compare FILE ANSWERS  # compare a solver's answers ({"node:tier": answer}) with FILE
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
import os
DIR = Path(os.environ.get("CHECKS_DIR", HERE / "checks"))
GRAPH = HERE / "graph.json"
TIERS = ("concept", "trap")
TYPES = {"MCQ", "MSQ", "NAT"}
BANNED = ("todo", "tbd", "probably", "uncertain", "as an ai", "all of the above", "none of the above",
          "i think", "not sure")


def graph_nodes():
    g = json.loads(GRAPH.read_text(encoding="utf-8"))
    out = {}

    def walk(n, path):
        out[n["id"]] = {"node": n, "path": path}
        for k in n.get("a", []):
            walk(k, path + [n["term"]])
    walk(g["root"], [])
    return out


def num(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool)


def validate_record(r, where, nodes):
    e = []
    at = f"{where} {r.get('node_id')}/{r.get('tier')}"
    for k in ("node_id", "tier", "type", "question", "answer", "explanation"):
        if k not in r:
            e.append(f"{at}: missing {k}")
    extra = set(r) - {"node_id", "tier", "type", "question", "options", "answer", "tolerance", "explanation"}
    if extra:
        e.append(f"{at}: unknown fields {sorted(extra)}")
    nid = r.get("node_id")
    if nid not in nodes:
        e.append(f"{at}: node_id not in graph.json")
    elif nodes[nid]["node"].get("hub"):
        e.append(f"{at}: hub nodes have no questions")
    if r.get("tier") not in TIERS:
        e.append(f"{at}: tier must be concept or trap")
    q, ex = r.get("question", ""), r.get("explanation", "")
    if not isinstance(q, str) or not 15 <= len(q) <= 320:
        e.append(f"{at}: question must be 15-320 characters (phone-first)")
    if not isinstance(ex, str) or not 20 <= len(ex) <= 450:
        e.append(f"{at}: explanation must be 20-450 characters")
    t, a, o = r.get("type"), r.get("answer"), r.get("options")
    if t not in TYPES:
        e.append(f"{at}: type must be MCQ, MSQ or NAT")
    elif t == "NAT":
        if o is not None:
            e.append(f"{at}: NAT has no options")
        if not num(a):
            e.append(f"{at}: NAT answer must be a number")
        if "tolerance" in r and (not num(r["tolerance"]) or r["tolerance"] < 0):
            e.append(f"{at}: tolerance must be a non-negative number")
    else:
        if "tolerance" in r:
            e.append(f"{at}: tolerance is for NAT only")
        if not (isinstance(o, list) and len(o) == 4 and all(isinstance(x, str) and 1 <= len(x) <= 110 for x in o)):
            e.append(f"{at}: exactly 4 options of 1-110 characters")
        elif len({x.strip().lower() for x in o}) != 4:
            e.append(f"{at}: options must be distinct")
        if t == "MCQ" and not (isinstance(a, int) and not isinstance(a, bool) and 0 <= a <= 3):
            e.append(f"{at}: MCQ answer must be one index 0-3")
        if t == "MSQ":
            if not (isinstance(a, list) and a and all(isinstance(i, int) and 0 <= i <= 3 for i in a)
                    and a == sorted(set(a))):
                e.append(f"{at}: MSQ answer must be a sorted list of distinct indices 0-3")
    text = " ".join([str(q), str(ex)] + [str(x) for x in (o or [])]).lower()
    for b in BANNED:
        if b in text:
            e.append(f"{at}: banned phrase '{b}'")
    return e


def load_all():
    recs = []
    for f in sorted(DIR.glob("*.json")):
        data = json.loads(f.read_text(encoding="utf-8"))
        if not isinstance(data, list):
            raise SystemExit(f"{f.name}: must be a JSON list of records")
        recs += [(f.name, i, r) for i, r in enumerate(data)]
    return recs


def validate():
    nodes = graph_nodes()
    recs = load_all()
    errors, seen, texts = [], {}, {}
    for name, i, r in recs:
        errors += validate_record(r, f"{name}[{i}]", nodes)
        key = (r.get("node_id"), r.get("tier"))
        if key in seen:
            errors.append(f"{name}[{i}]: duplicate {key[0]}/{key[1]} (also in {seen[key]})")
        seen[key] = f"{name}[{i}]"
        t = (str(r.get("question", "")) + "||" + "|".join(map(str, r.get("options") or []))).strip().lower()
        if t in texts:
            errors.append(f"{name}[{i}]: same question text as {texts[t]}")
        texts[t] = f"{name}[{i}]"
    need = [n for n, v in nodes.items() if not v["node"].get("hub")]
    full = [n for n in need if all((n, t) in seen for t in TIERS)]
    return errors, len(recs), len(full), len(need)


def subtree(ids):
    nodes = graph_nodes()
    lines = []

    def walk(n, d):
        lines.append(f"{'  ' * d}{n['id']} | {n['term']} | {n['note']}")
        for k in n.get("a", []):
            walk(k, d + 1)
    for i in ids:
        v = nodes[i]
        lines.append(f"# path: {' > '.join(v['path'])}")
        walk(v["node"], 0)
    return "\n".join(lines)


if __name__ == "__main__":
    args = sys.argv[1:]
    if args[:1] == ["--nodes"]:
        print(subtree(args[1:]))
    elif args[:1] == ["file"]:
        nodes = graph_nodes()
        data = json.loads(Path(args[1]).read_text(encoding="utf-8"))
        errors, seen = [], set()
        for i, r in enumerate(data):
            errors += validate_record(r, f"[{i}]", nodes)
            k = (r.get("node_id"), r.get("tier"))
            if k in seen:
                errors.append(f"[{i}]: duplicate {k}")
            seen.add(k)
        want = []

        def walk(n):
            if not n.get("hub"):
                want.extend((n["id"], t) for t in TIERS)
            for c in n.get("a", []):
                walk(c)
        for root in args[2:]:
            if root.endswith("!"):  # "id!" = this node alone, without its subtree
                want.extend((root[:-1], t) for t in TIERS)
            else:
                walk(nodes[root]["node"])
        missing = [f"{a}/{b}" for a, b in want if (a, b) not in seen]
        for e in errors:
            print(e)
        print(f"{len(data)} record(s), {len(errors)} error(s), {len(missing)} missing: {' '.join(missing[:40])}")
        sys.exit(1 if errors or missing else 0)
    elif args[:1] == ["blind"]:
        data = json.loads(Path(args[1]).read_text(encoding="utf-8"))
        nodes = graph_nodes()
        out = [{"key": f"{r['node_id']}:{r['tier']}", "topic": " > ".join(nodes[r["node_id"]]["path"][1:] + [nodes[r["node_id"]]["node"]["term"]]),
                "type": r["type"], "question": r["question"], **({"options": r["options"]} if "options" in r else {})}
               for r in data]
        print(json.dumps(out, indent=1, ensure_ascii=False))
    elif args[:1] == ["compare"]:
        data = json.loads(Path(args[1]).read_text(encoding="utf-8"))
        ans = json.loads(Path(args[2]).read_text(encoding="utf-8"))
        bad = 0
        for r in data:
            k = f"{r['node_id']}:{r['tier']}"
            got = ans.get(k)
            want = r["answer"]
            ok = (num(got) and abs(got - want) <= r.get("tolerance", 0) + 1e-9) if r["type"] == "NAT" else got == want
            if not ok:
                bad += 1
                print(f"MISMATCH {k}: key {want}, solver {got}")
        print(f"{len(data) - bad}/{len(data)} agree")
        sys.exit(1 if bad else 0)
    else:
        errors, n, full, need = validate()
        for e in errors:
            print(e)
        print(f"{n} check record(s); {len(errors)} error(s). {full}/{need} nodes have both a Concept and a Trap Check.")
        sys.exit(1 if errors else 0)
