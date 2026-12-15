#!/usr/bin/env python3
"""
Recompute the answer of every computable question in pipeline/questions.json
(Tier 4 of the zero-hallucination pipeline: no LLM arithmetic).

Each check simulates the algorithm or evaluates the formula from scratch and asserts
that the stored key matches. Conceptual questions are listed as "reasoned" and skipped.

Usage:
    python3 pipeline/verify_answers.py
"""
import json
import math
import sys
from fractions import Fraction
from pathlib import Path

RECORDS = json.loads(Path(__file__).with_name("questions.json").read_text(encoding="utf-8"))
BY_KEY = {(r["node_id"], r["level"]): r for r in RECORDS}


# ---------------------------------------------------------------- CPU scheduling
def simulate(procs, policy, quantum=None):
    """procs: list of dicts name, arrival, burst[, prio]. Returns {name: completion}, timeline.
    policy: fcfs | sjf (non-preemptive) | srtf | prio (preemptive, low number = high) | rr."""
    t, done, rem = 0, {}, {p["name"]: p["burst"] for p in procs}
    order = {p["name"]: i for i, p in enumerate(procs)}
    arrival = {p["name"]: p["arrival"] for p in procs}
    prio = {p["name"]: p.get("prio", 0) for p in procs}
    timeline, queue, running = [], [], None
    arrived = set()

    def admit(now):
        for p in sorted(procs, key=lambda p: (p["arrival"], order[p["name"]])):
            if p["name"] not in arrived and p["arrival"] <= now:
                arrived.add(p["name"]); queue.append(p["name"])

    admit(t)
    while len(done) < len(procs):
        if not queue:
            t = min(arrival[n] for n in rem if n not in done and n not in arrived)
            admit(t); continue
        if policy == "fcfs":
            cur = queue.pop(0); run = rem[cur]
        elif policy == "sjf":
            cur = min(queue, key=lambda n: (rem[n], arrival[n], order[n])); queue.remove(cur); run = rem[cur]
        elif policy in ("srtf", "prio"):
            key = (lambda n: (rem[n], arrival[n], order[n])) if policy == "srtf" else (lambda n: (prio[n], arrival[n], order[n]))
            cur = min(queue, key=key); queue.remove(cur)
            future = [arrival[n] for n in rem if n not in arrived and arrival[n] > t]
            run = min([rem[cur]] + [a - t for a in future])
        elif policy == "rr":
            cur = queue.pop(0); run = min(quantum, rem[cur])
        t += run; rem[cur] -= run
        timeline.append((cur, t - run, t))
        admit(t)  # arrivals join before the preempted process (standard convention)
        if rem[cur] == 0:
            done[cur] = t
        else:
            queue.append(cur)
    return done, timeline


def waits(procs, done):
    return {p["name"]: done[p["name"]] - p["arrival"] - p["burst"] for p in procs}


def tats(procs, done):
    return {p["name"]: done[p["name"]] - p["arrival"] for p in procs}


def avg(d):
    return Fraction(sum(d.values()), len(d))


def P(spec):
    return [dict(name=n, arrival=a, burst=b, **({"prio": p[0]} if p else {})) for n, a, b, *p in spec]


# ---------------------------------------------------------------- page replacement
def faults(refs, frames, policy, initial=()):
    mem, count, last, loaded = list(initial), 0, {}, {}
    for i, p in enumerate(initial):
        loaded[p] = -len(initial) + i
    for i, p in enumerate(refs):
        if p in mem:
            last[p] = i
            continue
        count += 1
        if len(mem) == frames:
            if policy == "fifo":
                victim = min(mem, key=lambda x: loaded[x])
            elif policy == "lifo":
                victim = max(mem, key=lambda x: loaded[x])
            elif policy == "lru":
                victim = min(mem, key=lambda x: last.get(x, loaded[x]))
            elif policy == "mru":
                victim = max(mem, key=lambda x: last.get(x, loaded[x]))
            elif policy == "opt":
                fut = refs[i + 1:]
                victim = max(mem, key=lambda x: fut.index(x) if x in fut else math.inf)
            mem.remove(victim)
        mem.append(p); loaded[p] = i; last[p] = i
    return count


# ---------------------------------------------------------------- disk
def sstf(head, reqs):
    pending, order, moved = list(reqs), [], 0
    while pending:
        nxt = min(pending, key=lambda c: (abs(c - head), c))
        moved += abs(nxt - head); head = nxt; order.append(nxt); pending.remove(nxt)
    return order, moved


def c_look_up(head, reqs):
    up = sorted(c for c in reqs if c >= head)
    down = sorted(c for c in reqs if c < head)
    path = [head] + up + down
    return sum(abs(b - a) for a, b in zip(path, path[1:]))


# ---------------------------------------------------------------- helpers
COVERED = set()


def key(node, level):
    COVERED.add((node, level))
    return BY_KEY[(node, level)]


def expect_option(node, level, text):
    r = key(node, level)
    assert r["options"][r["answer"]] == text, f"{node}/{level}: key {r['options'][r['answer']]!r} != computed {text!r}"


def expect_value(node, level, value):
    r = key(node, level)
    tol = r.get("tolerance", 0) or 1e-9
    assert abs(float(r["answer"]) - float(value)) <= tol, f"{node}/{level}: key {r['answer']} != computed {value}"


CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


@check
def proc_mgmt_hard():  # GATE CSE 2025 Set 1: two processors, own priority orders
    burst = {"P1": 20, "P2": 16, "P3": 25, "P4": 10}
    rank = {"M1": ["P1", "P3", "P2", "P4"], "M2": ["P2", "P3", "P4", "P1"]}
    free = {"M1": 0, "M2": 0}; start = {}; waiting = list(burst)
    while waiting:
        m = min(free, key=lambda k: (free[k], k)); t = free[m]
        p = next(x for x in rank[m] if x in waiting)
        start[p] = t; free[m] = t + burst[p]; waiting.remove(p)
    expect_option("proc-mgmt", "hard", f"{sum(start.values()) / 4:.2f}")


@check
def forks():
    expect_option("syscalls-fork", "easy", str(2 ** 3 - 1))
    expect_value("syscalls-fork", "medium", 2 ** len([i for i in range(10) if i % 2 == 0]) - 1)
    procs, prints = 1, 0
    for _ in range(3):
        procs *= 2; prints += procs
    expect_value("syscalls-fork", "hard", prints)


@check
def ready_queue_entries():
    expect_value("proc-states", "hard", 1 + 20)  # one scanf + twenty printf completions


@check
def cpu_sched_group():
    ps = P([("A", 0, 3), ("B", 1, 6), ("C", 4, 4), ("D", 6, 2)])
    res = {pol: avg(tats(ps, simulate(ps, pol, 2)[0])) for pol in ("fcfs", "sjf", "srtf", "rr")}
    assert res == {"fcfs": Fraction(29, 4), "sjf": Fraction(27, 4), "srtf": Fraction(25, 4), "rr": Fraction(33, 4)}, res
    expect_option("cpu-sched", "medium", "Shortest remaining time")
    ps = P([("A", 0, 10), ("B", 2, 6), ("C", 4, 3), ("D", 6, 7)])
    s = avg(waits(ps, simulate(ps, "srtf")[0])); n = avg(waits(ps, simulate(ps, "sjf")[0]))
    fmt = lambda f: str(int(f)) if f.denominator == 1 else str(float(f))
    expect_option("cpu-sched", "hard", f"SRTF = {fmt(s)}, NP-SJF = {fmt(n)}")


@check
def srtf_leaf():
    ps = P([("P1", 0, 10), ("P2", 1, 13), ("P3", 2, 6), ("P4", 8, 9)])
    expect_option("sjf-srtf", "medium", str(avg(tats(ps, simulate(ps, "srtf")[0]))))
    ps = P([("P1", 0, 12), ("P2", 2, 4), ("P3", 3, 6), ("P4", 8, 5)])
    expect_value("sjf-srtf", "hard", avg(waits(ps, simulate(ps, "srtf")[0])))


@check
def round_robin_leaf():
    ps = P([("P1", 0, 5), ("P2", 1, 7), ("P3", 3, 4)])
    f = lambda done: ", ".join(sorted(done, key=done.get))
    expect_option("round-robin", "medium", f"FCFS: {f(simulate(ps, 'fcfs')[0])} · RR2: {f(simulate(ps, 'rr', 2)[0])}")
    required = {("S", "Q"): 1, ("R", "Q"): 1, ("Q", "R"): 2, ("S", "P"): 0}
    possible = []
    for opt in key("round-robin", "hard")["options"]:
        bursts = dict(part.strip().split(" = ") for part in opt.split(","))
        ps = P([(n, 0, int(bursts[n])) for n in "PQRS"])
        tl = simulate(ps, "rr", 4)[1]
        seq = [c for c, _, _ in tl]
        switches = {}
        for a, b in zip(seq, seq[1:]):
            if a != b:
                switches[(a, b)] = switches.get((a, b), 0) + 1
        possible.append(all(switches.get(k, 0) == v for k, v in required.items()))
    assert possible.count(False) == 1, possible
    r = key("round-robin", "hard")
    assert possible.index(False) == r["answer"], possible


@check
def priority_leaf():
    ps = P([("P1", 0, 11, 2), ("P2", 5, 28, 0), ("P3", 12, 2, 3), ("P4", 2, 10, 1), ("P5", 9, 16, 4)])
    expect_value("priority", "hard", avg(waits(ps, simulate(ps, "prio")[0])))


@check
def race_values():
    def runs():
        # P1: C = B - 1; B = 2*C.  P2: D = 2*B; B = D - 1.  Interleave the four steps.
        import itertools
        steps = {"P1": ["r1", "w1"], "P2": ["r2", "w2"]}
        for order in set(itertools.permutations(["P1", "P1", "P2", "P2"])):
            B, C, D, idx = 2, None, None, {"P1": 0, "P2": 0}
            for p in order:
                s = steps[p][idx[p]]; idx[p] += 1
                if s == "r1": C = B - 1
                elif s == "w1": B = 2 * C
                elif s == "r2": D = 2 * B
                else: B = D - 1
            yield B
    expect_value("critical-section", "medium", len(set(runs())))


@check
def semaphores_leaf():
    # T1: wait S3, print C, signal S2; T2: wait S1, print B, signal S3; T3: wait S2, print A, signal S1
    threads = {"T1": ("S3", "C", "S2"), "T2": ("S1", "B", "S3"), "T3": ("S2", "A", "S1")}
    for i, opt in enumerate(key("semaphores", "easy")["options"]):
        sem = {k: int(v) for k, v in (part.split(" = ") for part in opt.split(", "))}
        # the output is forced only if exactly one thread can run at every step
        out, ok = "", True
        for _ in range(9):
            ready = [t for t, (w, _, _) in threads.items() if sem[w] > 0]
            if len(ready) != 1:
                ok = False; break
            w, ch, s = threads[ready[0]]; sem[w] -= 1; out += ch; sem[s] += 1
        if ok and out == "BCABCABCA":
            assert i == key("semaphores", "easy")["answer"], opt
    expect_value("semaphores", "medium", max(s0 for s0 in range(0, 40) if s0 + 12 < 20))


@check
def deadlock_leaf():
    # minimum units so 3 programs needing 3 each can never deadlock: n(k-1)+1
    expect_value("deadlock", "medium", 3 * (3 - 1) + 1)


@check
def contiguous_leaf():
    parts = [200, 400, 600, 500, 300, 250]; free = list(parts)
    for p in [357, 210, 468, 491]:
        free.remove(min(h for h in free if h >= p))
    expect_option("contiguous", "medium", " and ".join(f"{h} KB" for h in sorted(free)))
    holes = [20, 4, 25, 18, 7, 9, 15, 12]
    for p in [16, 9]:
        h = min(x for x in holes if x >= p); holes.remove(h)
        if h - p: holes.append(h - p)
    expect_value("contiguous", "hard", sum(1 for h in holes if h < 8))


@check
def paging_numbers():
    expect_value("paging", "medium", 2 ** (32 - 12) * 4 / 2 ** 20)
    expect_value("paging", "hard", 2 ** (40 - 14) * 6 / 2 ** 20)
    expect_value("page-tables", "medium", 32 - 12 - int(math.log2(4096 // 8)))
    pages = 2 ** 31 // 2 ** 12
    l3 = math.ceil(pages / 2 ** 9); l2 = math.ceil(l3 / 2 ** 9); l1 = 1
    expect_value("page-tables", "hard", (l1 + l2 + l3) * 4)


@check
def tlb_numbers():
    expect_value("tlb", "easy", 0.6 * (10 + 80) + 0.4 * (10 + 80 + 80))
    expect_value("tlb", "medium", (40 - 13) - int(math.log2(128 // 4)))
    entries = 2 ** 20 // 2 ** 12
    bits = 4 + (36 - 12) + (30 - 12) + 2
    expect_value("tlb", "hard", entries * bits // 8)


@check
def demand_paging_numbers():
    p = 1e-6
    expect_option("virtual-memory", "medium", f"{round((1 - p) * 20 + p * 10e6)} ns")
    hit, miss = 20 + 100, 20 + 100 + 100
    fault = 0.8 * (20 + 100 + 5000 + 100) + 0.2 * (20 + 100 + 5000 + 5000 + 100)
    expect_value("demand-paging", "hard", 0.95 * hit + 0.05 * (0.9 * miss + 0.1 * fault))


@check
def replacement_numbers():
    expect_value("page-replacement", "medium", faults([4, 7, 6, 1, 7, 6, 1, 2, 7, 2], 3, "lru"))
    ref = [1, 2, 3, 2, 4, 1, 3, 2, 4, 1]
    o, f, l = (faults(ref, 3, x) for x in ("opt", "fifo", "lru"))
    assert (o, f, l) == (5, 6, 9), (o, f, l)
    expect_option("page-replacement", "hard", "OPTIMAL < FIFO < LRU")
    # Pages 101-120 are never referenced, so (as the official key assumes) the first
    # 20 faults simply fill those frames: equivalent to starting with empty frames.
    ref = list(range(1, 101)) * 3
    res = {pol: faults(ref, 20, pol) for pol in ("opt", "lru", "fifo", "lifo", "mru")}
    assert res == {"opt": 260, "lru": 300, "fifo": 300, "lifo": 262, "mru": 260}, res
    same = [pol for pol in ("lru", "fifo", "lifo", "mru") if res[pol] == res["opt"]]
    assert same == ["mru"], res
    expect_option("virtual-memory", "hard", "Most recently used")


@check
def storage_numbers():
    ns_per_word = 4 / (512 * 1000 / 0.020) * 1e9   # 512 KB per 20 ms rotation (KB = 1000, as keyed)
    pct = 40 / ns_per_word * 100
    opts = [int(o) for o in key("storage-io", "hard")["options"]]
    expect_option("storage-io", "hard", str(min(opts, key=lambda o: abs(o - pct))))
    expect_value("file-allocation", "hard", (100e6 - (100e6 / 1e3) * 4) / 1e6)
    per = 1024 // 4
    size = (10 + per + per ** 2 + per ** 3) * 1024
    expect_option("inodes", "easy", f"2^{round(math.log2(size))} bytes")
    per = 128 // 8
    expect_option("inodes", "medium", f"{(8 + per + per ** 2) * 128 // 1024} KB")
    per = 4096 // 4
    expect_value("inodes", "hard", round((12 + per + per ** 2) * 4096 / 2 ** 30, 1))


@check
def disk_numbers():
    order, _ = sstf(100, [155, 85, 110, 30, 115])
    names = {155: "P", 85: "Q", 110: "R", 30: "S", 115: "T"}
    assert [names[c] for c in order] == list("RTQSP"), order
    expect_option("disk", "hard", f"{sstf(50, [4, 34, 10, 7, 19, 73, 2, 15, 6, 20])[1]} ms")
    order, _ = sstf(100, [30, 85, 90, 100, 105, 110, 135, 145])
    expect_value("disk-sched", "medium", order.index(90))
    expect_value("disk-sched", "hard", c_look_up(63, [47, 38, 121, 191, 87, 11, 92, 10]))
    sectors = 16 * 128 * 256
    expect_option("disk-time", "easy", f"{sectors * 512 // 2 ** 20} MB, {int(math.log2(sectors))} bits")
    expect_option("disk-time", "medium", f"{100 * (10 + 60_000 / 6000 / 2) / 1000:.2f} s")
    rot = 60_000 / 6000
    expect_value("disk-time", "hard", round(3000 * (5 + rot / 2 + rot / 500) / 1000, 2))


if __name__ == "__main__":
    failed = 0
    for fn in CHECKS:
        try:
            fn()
            print(f"ok    {fn.__name__}")
        except AssertionError as e:
            failed += 1
            print(f"FAIL  {fn.__name__}: {e}")
    print(f"\n{len(CHECKS) - failed}/{len(CHECKS)} check groups passed. "
          f"{len(COVERED)} of {len(RECORDS)} answers recomputed; the other "
          f"{len(RECORDS) - len(COVERED)} are conceptual and checked by reasoning against the source key.")
    sys.exit(1 if failed else 0)
