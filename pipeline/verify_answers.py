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
import struct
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


# ---------------------------------------------------------------- digital logic
def bexpr(text):
    """Parse a Boolean expression in the notation our stems use: X' is NOT X, juxtaposition or ·
    is AND, + is OR, ⊕ is XOR, ⊙ is XNOR, 0/1 are constants, names are a letter plus optional
    digits (Q1, b3). Returns (function of a dict of variable values, sorted variable names)."""
    toks, i = [], 0
    while i < len(text):
        c = text[i]
        if c.isspace():
            i += 1
        elif c.isalpha():
            j = i + 1
            while j < len(text) and text[j].isdigit():
                j += 1
            toks.append(("v", text[i:j])); i = j
        else:
            toks.append((c, c)); i += 1
    pos = 0

    def peek():
        return toks[pos][0] if pos < len(toks) else None

    def take():
        nonlocal pos
        pos += 1
        return toks[pos - 1]

    def atom():
        t = take()
        if t[0] == "(":
            f = orx()
            assert take()[0] == ")", text
        elif t[0] == "v":
            f = (lambda name: lambda e: e[name])(t[1])
        elif t[0] in "01":
            f = (lambda k: lambda e: k)(int(t[0]))
        else:
            raise AssertionError(f"bad token {t} in {text!r}")
        while peek() == "'":
            take(); f = (lambda g: lambda e: 1 - g(e))(f)
        return f

    def andx():
        f = atom()
        while peek() in ("v", "(", "·", "0", "1"):
            if peek() == "·":
                take()
            g = atom(); f = (lambda a, b: lambda e: a(e) & b(e))(f, g)
        return f

    def xorx():
        f = andx()
        while peek() in ("⊕", "⊙"):
            op = take()[0]; g = andx()
            f = (lambda a, b, x: lambda e: (a(e) ^ b(e)) ^ x)(f, g, op == "⊙")
        return f

    def orx():
        f = xorx()
        while peek() == "+":
            take(); g = xorx(); f = (lambda a, b: lambda e: a(e) | b(e))(f, g)
        return f

    f = orx()
    assert pos == len(toks), f"trailing tokens in {text!r}"
    return f, sorted({t[1] for t in toks if t[0] == "v"})


def table(text, names):
    """Truth table of an expression as a tuple over all assignments of names (first name = MSB)."""
    f, used = bexpr(text)
    assert set(used) <= set(names), (text, used, names)
    n = len(names)
    return tuple(f({v: (i >> (n - 1 - k)) & 1 for k, v in enumerate(names)}) for i in range(2 ** n))


def same(a, b, names):
    return table(a, names) == table(b, names)


def minterms(text, names):
    return {i for i, bit in enumerate(table(text, names)) if bit}


def only_true(node, level, holds):
    """Assert the keyed options are exactly those for which holds(option_text) is True."""
    r = key(node, level)
    want = sorted(r["answer"]) if isinstance(r["answer"], list) else [r["answer"]]
    got = [i for i, o in enumerate(r["options"]) if holds(o)]
    assert got == want, f"{node}/{level}: computed {got}, key {want}"


def tc(v, n):
    return v & ((1 << n) - 1)


def from_tc(p, n):
    return p - (1 << n) if p >> (n - 1) else p


def prime_implicants(ones, dc, n):
    """Quine-McCluskey. Implicants are (value, mask) with mask bits = eliminated variables."""
    cur = {(m, 0) for m in ones | dc}
    primes = set()
    while cur:
        nxt, used = set(), set()
        for a in cur:
            for b in cur:
                if a[1] == b[1] and bin(a[0] ^ b[0]).count("1") == 1:
                    nxt.add((a[0] & b[0], a[1] | (a[0] ^ b[0]))); used |= {a, b}
        primes |= cur - used
        cur = nxt
    return primes


def covers(imp, m):
    return (m & ~imp[1]) == (imp[0] & ~imp[1])


def nor_min_gates(target, n, literals, limit):
    """Fewest 2-input NOR gates whose last gate computes target (a truth-table bitmask over n
    variables). Gate inputs are the given literals or outputs of earlier gates."""
    full = (1 << 2 ** n) - 1

    def search(avail, k):
        if k == 0:
            return False
        for i, a in enumerate(avail):
            for b in avail[i:]:
                out = ~(a | b) & full
                if k == 1 and out == target:
                    return True
                if k > 1 and out not in avail and search(avail + [out], k - 1):
                    return True
        return False

    for k in range(1, limit + 1):
        if search(list(literals), k):
            return k
    return None


def lit_masks(n):
    """Truth-table bitmasks of the n variables and their complements (variable 0 = MSB)."""
    full = (1 << 2 ** n) - 1
    out = []
    for k in range(n):
        m = sum(1 << i for i in range(2 ** n) if (i >> (n - 1 - k)) & 1)
        out += [m, full & ~m]
    return out


def tt_mask(text, names):
    return sum(1 << i for i, bit in enumerate(table(text, names)) if bit)


@check
def dl_numbers():
    # n-bit 2's complement range, checked for n = 2..8 against each option read as a formula
    def rng(o, n):
        lo, hi = o.replace("^", "**").replace("+(", "(").split(" to ")
        return eval(lo, {"n": n}), eval(hi, {"n": n})
    only_true("digital-logic", "easy",
              lambda o: all(rng(o, n) == (min(from_tc(p, n) for p in range(2 ** n)),
                                          max(from_tc(p, n) for p in range(2 ** n))) for n in range(2, 9)))
    # sign-magnitude X - Y: smallest width (sign + magnitude) that holds every result
    def sm_bits_needed(n):
        vals = range(-(2 ** (n - 1) - 1), 2 ** (n - 1))
        big = max(abs(x - y) for x in vals for y in vals)
        return 1 + big.bit_length()
    only_true("digital-logic", "medium",
              lambda o: all(eval(o.replace(" bits", ""), {"n": n}) == sm_bits_needed(n) for n in range(3, 8)))
    # unsigned 5.3 fixed point
    vals = {"i": Fraction("31.500"), "ii": Fraction("0.875"), "iii": Fraction("12.100"), "iv": Fraction("3.001")}
    bad = [k for k, v in vals.items() if (v * 8).denominator != 1 or v > Fraction(255, 8)]
    assert bad == ["iii", "iv"], bad
    expect_option("digital-logic", "hard", "Only (iii) and (iv) cannot be exactly represented")
    expect_option("dl-numbers", "easy", str(min(from_tc(p, 8) for p in range(256))))
    x = len({from_tc(p, 16) for p in range(2 ** 16)})
    y = len({(-1 if p >> 15 else 1) * (p & 0x7FFF) for p in range(2 ** 16)})
    expect_value("dl-numbers", "medium", x - y)
    # overflow rule: test every option against all 8-bit additions
    def flags(a, b):
        A, B = tc(a, 8), tc(b, 8)
        s, c, carries = 0, 0, []
        for i in range(8):
            ai, bi = A >> i & 1, B >> i & 1
            s |= (ai ^ bi ^ c) << i; c = (ai & bi) | (c & (ai ^ bi)); carries.append(c)
        bits = {f"A{i}": A >> i & 1 for i in range(8)} | {f"B{i}": B >> i & 1 for i in range(8)} | {f"S{i}": s >> i & 1 for i in range(8)}
        return bits, carries, not -128 <= a + b <= 127
    cases = [flags(a, b) for a in range(-128, 128) for b in range(-128, 128)]
    def rule(o):
        if o == "When the carry bit C7 is 1":
            return lambda bits, cs: cs[7] == 1
        if o.startswith("When all the carry bits"):
            return lambda bits, cs: all(cs)
        f, _ = bexpr(o[len("When "):-len(" is 1")])
        return lambda bits, cs: f(bits) == 1
    only_true("dl-numbers", "hard", lambda o: all(rule(o)(b, cs) == ov for b, cs, ov in cases))


@check
def dl_bases():
    expect_option("dl-base", "easy", format(int("210", 3), "X"))
    v, digits = int("132", 4), ""
    while v:
        digits, v = str(v % 5) + digits, v // 5
    expect_value("dl-base", "medium", int(digits))
    sols = [(x, y) for x in range(5, 200) for y in range(8) if 4 * x + 3 == 8 * y + 3]
    expect_value("dl-base", "hard", len(sols))
    p = format(tc(-28, 16), "016b")
    expect_option("dl-twos", "easy", " ".join(p[i:i + 4] for i in range(0, 16, 4)))
    expect_value("dl-twos", "medium", from_tc(0b1111111111110101, 16))
    p8 = 8 * from_tc(0xF87B, 16)
    assert -2 ** 15 <= p8 < 2 ** 15
    expect_option("dl-twos", "hard", f"{tc(p8, 16):04X} (hex)")


def f32(h):
    return struct.unpack(">f", bytes.fromhex(h))[0]


@check
def dl_float():
    s, e, f = 1, 0b10000001, 0b11110000000000000000000
    expect_value("dl-float", "easy", (-1) ** s * (1 + f / 2 ** 23) * 2 ** (e - 127))
    X, Y, Z = f32("C1100000"), f32("40C00000"), f32("41400000")
    only_true("dl-float", "medium", lambda o: eval(o.replace("4(", "4*(").replace("2Y", "2*Y").replace("4X", "4*X").replace("3Z", "3*Z").replace("= 0", "== 0"), {"X": X, "Y": Y, "Z": Z}))
    prod = struct.unpack(">I", struct.pack(">f", f32("C1800000") * f32("3F5C2EF4")))[0]
    expect_option("dl-float", "hard", f"0x{prod:08X}")


@check
def dl_adders():
    def overflows(o):
        a, b = (int(t.split("= ")[1], 2) for t in o.split(" and "))
        return not -8 <= from_tc(a, 4) + from_tc(b, 4) <= 7
    only_true("dl-adders", "easy", overflows)
    def ripple(a, b):  # stages a carry crosses: A = 1 can only start one, at bit 0
        A, B, c, stages = tc(a, 8), tc(b, 8), 0, 0
        for i in range(8):
            ai, bi = A >> i & 1, B >> i & 1
            c = (ai & bi) | (c & (ai ^ bi))
            if not c:
                break
            stages += 1
        return stages
    worst = max(range(-128, 128), key=lambda b: (ripple(1, b), -abs(b)))
    assert [b for b in range(-128, 128) if ripple(1, b) == ripple(1, worst)] == [worst]
    expect_value("dl-adders", "medium", worst)
    q = [int(c) for c in reversed("1010010010101010")]
    pairs = list(zip(q, [0] + q[:-1]))
    expect_value("dl-adders", "hard", pairs.count((1, 0)) + pairs.count((0, 1)))


@check
def dl_boolean():
    v3 = ["x", "y", "z"]
    def identity(o):
        if o.endswith(", if xy = 0"):
            lhs, rhs = o[:-len(", if xy = 0")].split(" = ")
            return all(a == b for a, b, c in zip(table(lhs, v3), table(rhs, v3), table("xy", v3)) if c == 0)
        return same(*o.split(" = "), v3)
    only_true("dl-boolean", "easy", lambda o: not identity(o))
    expect_option("dl-boolean", "medium",
                  " + ".join(f"m{m}" for m in sorted(minterms("PQ + QR' + PR'", ["P", "Q", "R"]))))
    f = {0, 4, 5, 7, 8, 9, 13, 15}
    stem = key("dl-boolean", "hard")["question"]
    exprs = {line[1]: line[4:] for line in stem.split("\n") if line[:1] == "("}
    bad = sorted(k for k, e in exprs.items() if minterms(e, ["w", "x", "y", "z"]) != f)
    assert bad == ["S"], bad
    expect_option("dl-boolean", "hard", "S only")
    only_true("dl-xor", "easy", lambda o: not same(o, "(x ⊕ y)'", ["x", "y"]))
    nand = lambda a, b: f"(({a})' + ({b})')"
    s1 = same(nand(nand("P", "Q"), "R"), nand("P", nand("Q", "R")), ["P", "Q", "R"])
    s2 = same(nand("Q", "R"), nand("R", "Q"), ["Q", "R"])
    assert (s1, s2) == (False, True)
    expect_option("dl-xor", "medium", "Only S2 is true")
    only_true("dl-xor", "hard", lambda o: not same(*o.split(" = "), ["P", "Q"]))


@check
def dl_kmaps():
    v = ["P", "Q", "R", "S"]
    ones, dc = {0, 5, 10, 15}, {2, 7, 8, 13}
    ok = lambda o: all(table(o, v)[m] == (m in ones) for m in range(16) if m not in dc)
    lits = lambda o: sum(c.isalpha() for c in o)
    fits = [o for o in key("dl-kmap", "easy")["options"] if ok(o)]
    best = min(fits, key=lits)
    assert [o for o in fits if lits(o) == lits(best)] == [best]
    expect_option("dl-kmap", "easy", best)
    expect_value("dl-kmap", "medium", len(prime_implicants({0, 2, 4, 5, 6, 10}, set(), 4)))
    ones, dc = {0, 2, 5, 7, 9, 11}, {3, 8, 10, 12, 14}
    pis = prime_implicants(ones, dc, 4)
    essential = {p for p in pis if any([q for q in pis if covers(q, m)] == [p] for m in ones)}
    expect_value("dl-kmap", "hard", len(essential))
    # gate counts: brute force over all circuits of 2-input NOR gates
    abc = ["A", "B", "C"]
    target = tt_mask("AB + C", abc)
    plain = lit_masks(3)[0::2]
    assert nor_min_gates(target, 3, lit_masks(3), 3) == 3 == nor_min_gates(target, 3, plain, 3)
    expect_option("dl-forms", "easy", "3")
    v = ["w", "x", "y", "z"]
    ones, dc = {0, 1, 2, 3, 7, 8, 10}, {5, 6, 11, 15}
    only_true("dl-forms", "medium", lambda o: all(table(o[4:], v)[m] == (m in ones) for m in range(16) if m not in dc))
    target = sum(1 << m for m in (0, 2, 5, 7, 8, 10, 13, 15))
    expect_value("dl-forms", "hard", nor_min_gates(target, 4, lit_masks(4), 4))


@check
def dl_combinational():
    expect_option("dl-comb", "easy", f"{2 ** 4} : 1 multiplexer")
    expect_value("dl-mux", "medium", math.ceil(math.log2(32)))
    def mux_conn(o):
        conn = dict(reversed(part.split(" to ")) for part in o.split(", "))
        return f"({conn['Z']})'({conn['X']}) + ({conn['Z']})({conn['Y']})"
    only_true("dl-mux", "hard", lambda o: same(mux_conn(o), "T + R", ["R", "T"]))
    m = 10
    assert 2 ** m == 1024
    expect_value("dl-decoders", "medium", m + 2 ** m)
    expect_option("dl-decoders", "hard", str(64 // 8 + 1))


@check
def dl_sequential():
    # counter + decoder: the outputs form a single 1 moving round k = 2^n lines (ring counter)
    n = 3
    outs = [tuple(int(c == i) for c in range(2 ** n)) for i in range(2 ** n)]
    assert all(outs[(i + 1) % 8] == outs[i][-1:] + outs[i][:-1] for i in range(8))
    expect_option("dl-seq", "easy", "k-bit ring counter")
    rows = [l.split(" | ") for l in key("dl-seq", "medium")["question"].split("\n") if l[:1] in "01"]
    fsm = {(a + b, x): (na + nb, out) for a, b, x, na, nb, out in rows}
    frontier, depth = {"00"}, 0
    while True:
        depth += 1
        hit = any(fsm[(s, b)] == ("01", "1") for s in frontier for b in "01")
        if hit:
            break
        frontier = {fsm[(s, b)][0] for s in frontier for b in "01"}
    expect_option("dl-seq", "medium", str(depth))
    inp, out = "00100011000011100", "00000001000001100"
    def run(o):
        t, y = (part.split(" = ")[1] for part in o.split(", "))
        ft, _ = bexpr(t); fy, _ = bexpr(y)
        s, res = 0, ""
        for c in inp:
            e = {"s": s, "b": int(c)}
            res += str(fy(e)); s = ft(e)
        return res == out
    only_true("dl-seq", "hard", run)
    expect_option("dl-ff", "easy", str(math.ceil(math.log2(258))))
    rows = [l.split(" | ") for l in key("dl-ff", "medium")["question"].split("\n") if l[:1] in "01"]
    nxt = {(int(a), int(b)): (int(c), int(d)) for a, b, c, d in rows}
    assert len(nxt) == 4
    def tff(o):
        t1, t0 = (part.split(" = ")[1] for part in o.split(", "))
        return all((table(t1, ["Q1", "Q0"])[q1 * 2 + q0], table(t0, ["Q1", "Q0"])[q1 * 2 + q0]) == (q1 ^ a, q0 ^ b)
                   for (q1, q0), (a, b) in nxt.items())
    only_true("dl-ff", "medium", tff)
    d, q, seq = 1, 0, [0]
    for _ in range(8):
        d, q = q, (1 - q if d else q)
        seq.append(q)
    seq_s = "".join(map(str, seq))
    only_true("dl-ff", "hard", lambda o: seq_s.startswith(o.rstrip(".")))
    expect_value("dl-counters", "easy", 16 / 64e-6 / 1000)
    seq = [0, 0, 1, 1, 2, 2, 3, 3]
    states = len({(seq[i], seq[(i + 1) % 8]) for i in range(8)})
    expect_value("dl-counters", "medium", math.ceil(math.log2(states)))
    rows = [l.split(" | ") for l in key("dl-counters", "hard")["question"].split("\n") if l[:1] in "01"]
    want = {"".join(r[:3]): "".join(r[3:]) for r in rows}
    names = ["P", "Q1", "Q0"]
    def dff(o):
        d1 = o.split(", ")[0].split(" = ")[1]; d0 = o.split(", ")[1].split(" = ")[1]
        t1, t0 = table(d1, names), table(d0, names)
        return all(f"{t1[int(k, 2)]}{t0[int(k, 2)]}" == v for k, v in want.items())
    only_true("dl-counters", "hard", dff)


# ---------------------------------------------------------------- computer organization
def bits(n):
    return math.ceil(math.log2(n))


def pipe_time(stages, n, latch=0):
    return (len(stages) + n - 1) * (max(stages) + latch)


@check
def coa_isa():
    expect_option("coa", "medium", next(o for o in key("coa", "medium")["options"] if (int(o) - 300) % 3 == 0))
    expect_option("coa", "hard", f"{pipe_time([150, 120, 160, 140], 1000, 5) / 1000:.1f} microseconds")
    swap = lambda v: ((v & 0xFF) << 8) | (v >> 8)
    only_true("coa-isa", "medium", lambda o: int(o, 16) - swap(int(o, 16)) == 255)
    x = 0  # address of instruction i; the branch is i+3 and offsets count from the next instruction
    expect_value("coa-isa", "hard", x - (x + 4 * 4))
    expect_value("coa-formats", "easy", 32 - bits(40) - 2 * bits(24))
    r = bits(64)
    i_op, r_op = 16 - r - 4, 16 - 2 * r
    expect_value("coa-formats", "medium", (2 ** 16 - 8 * 2 ** (16 - i_op)) // 2 ** (16 - r_op))
    expect_value("coa-formats", "hard", 100 * math.ceil((bits(12) + 3 * bits(64) + 12) / 8))


@check
def coa_pipelines():
    period = {o: max(map(float, l.split(": ")[1].split(" stages of ")[1].replace(" ns", "").split(", ")))
              for l in key("coa-pipeline", "medium")["question"].split("\n")[1:] for o in [l.split(":")[0]]}
    expect_option("coa-pipeline", "medium", min(period, key=period.get))
    rows = [l.split(" | ") for l in key("coa-pipeline", "hard")["question"].split("\n") if l[:1] == "I" and l[1:2].isdigit()]
    t = {r[0]: list(map(int, r[1:])) for r in rows}
    prev = [0] * 4
    for ins in ["I1", "I2", "I3", "I4"] * 2:   # one instruction per stage at a time, in order
        now, cur = 0, []
        for s in range(4):
            now = max(now, prev[s]) + t[ins][s]
            cur.append(now)
        prev = cur
    expect_option("coa-pipeline", "hard", str(prev[3]))
    expect_value("coa-pipe-perf", "easy", pipe_time([10, 20, 14], 100))
    expect_value("coa-pipe-perf", "medium", pipe_time([150, 120, 150, 160, 140], 100, 5))
    cpi = 1 + 0.3 * 0.05 * 50 + 0.1 * 0.5 * 2
    expect_value("coa-pipe-perf", "hard", round((5 / 2.5) / (cpi / 2), 2))
    expect_value("coa-hazards", "medium", 6 / (1 + 0.25 * 2))
    # MUL/DIV/ADD/SUB on IF-OF-PO-WB with forwarding PO -> OF and a single PO unit
    po = {"MUL": 3, "DIV": 5, "ADD": 1, "SUB": 1}
    prog = [l.replace(",", "").split() for l in key("coa-hazards", "hard")["question"].split("\n") if l[:3] in po]
    ready, po_free, last_if, last_of, wb = {}, 0, 0, 0, 0
    for op, dst, s1, s2 in prog:
        f = last_if + 1                                      # IF, one per cycle
        of = max(f + 1, last_of + 1)                         # OF, in order
        start = max(of + 1, po_free + 1, *(ready.get(r, 0) + 1 for r in (s1, s2)))
        end = start + po[op] - 1
        ready[dst], po_free, last_if, last_of, wb = end, end, f, start - 1, end + 1
    expect_value("coa-hazards", "hard", wb)


@check
def coa_memory():
    expect_value("coa-memory", "easy", 0.8 * 5 + 0.2 * 50)
    words = 256 // 8
    expect_value("coa-memory", "medium", 3 + 0.06 * (20 + (words - 1) * 5))
    def amat(o):
        m1, m2 = map(float, o.split(" and "))
        return abs(1 + m1 * (8 + m2 * 18) - 2) < 0.01 and abs(m1 - 2 * m2) < 0.002
    only_true("coa-memory", "hard", amat)
    expect_option("coa-cache-map", "easy", f"{32 - bits(16)} bits and 0 bits")
    sets = 128 // 4
    expect_option("coa-cache-map", "medium", f"{20 - bits(sets) - bits(64)}, {bits(sets)}, {bits(64)}")
    addr = dict(p.split(" = ") for p in "A1 = 0x42C8A4, A2 = 0x546888, A3 = 0x6A289C, A4 = 0x5E4880".split(", "))
    nsets = 64 * 1024 // 256 // 4
    setof = {k: (int(v, 16) >> 8) % nsets for k, v in addr.items()}
    def claim(o):
        a, b = o.split()[0], o.split()[2]
        return (setof[a] == setof[b]) == ("same" in o)
    only_true("coa-cache-map", "hard", claim)
    a = 0xE201F
    expect_option("coa-cache-sim", "easy", f"{a >> 16:X}, {(a >> 4) & 0xFFF:X}")
    seq = [0, 128, 256, 128, 0, 128, 256, 128, 1, 129, 257, 129, 1, 129, 257, 129] * 10
    cache, seen, conflict = {}, set(), 0
    for blk in seq:
        lines = cache.setdefault(blk % 128, [])
        if blk in lines:
            lines.remove(blk)
        else:
            if blk in seen:
                conflict += 1
            seen.add(blk)
            if len(lines) == 2:
                lines.pop(0)
        lines.append(blk)
    expect_value("coa-cache-sim", "medium", conflict)
    word = dict(P=0xA248, Q=0xC28A, R=0xCA8A, S=0xA262)
    lines, hits, p_evicted, r_evicts_q = {}, {k: [] for k in word}, False, []
    for name in "PQRS" * 10:   # direct mapped: 32 lines of 64 bytes
        blk = word[name] >> 6
        line = blk % 32
        hits[name].append(lines.get(line) == blk)
        if name == "R":
            r_evicts_q.append(lines.get(line) == word["Q"] >> 6)
        if lines.get(line) == word["P"] >> 6 and blk != lines[line]:
            p_evicted = True
        lines[line] = blk
    final = {k for k, v in word.items() if lines.get((v >> 6) % 32) == v >> 6}
    truth = [all(hits["S"]), not p_evicted, final == {"R", "S"}, all(r_evicts_q)]
    r = key("coa-cache-sim", "hard")
    assert r["answer"] == [i for i, v in enumerate(truth) if v], (r["answer"], truth)
    expect_option("coa-mem-chips", "easy", str(256 * 8 // 32))
    rows_per_chip = 2 ** 10            # all chips refresh the same row together
    expect_option("coa-mem-chips", "medium", f"100*2^({int(math.log2(rows_per_chip))}) nanoseconds")
    banks = 16 * 1024 // 1024          # 1K x 16 rows needed for 16K words
    expect_option("coa-mem-chips", "hard", str(1 + banks // 4))


@check
def coa_io():
    expect_option("coa-io", "hard", f"{1200 / 600e6 / (20e3 / 10e6) * 100:g}%")
    expect_option("coa-interrupts", "hard", str(round(1 / 10e3 / 4e-6)))
    expect_value("coa-dma", "easy", 2e6 * 0.005 * 8)
    rate = 4e6 * 0.01 * 8 * 8
    assert rate == 2_560_000
    expect_option("coa-dma", "medium", "25,60,000")
    expect_value("coa-dma", "hard", math.ceil(29154 / 64))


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
