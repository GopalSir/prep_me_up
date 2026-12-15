#!/usr/bin/env python3
"""
Deterministic Algorithm Trace Generator (Zero LLM Math).

Computes exact page-fault counts for FIFO, LRU, and Optimal page replacement
on canonical reference strings so numerical trace checks are 100% mathematically sound.
"""
import json

def simulate_fifo(pages: list[int], frames: int) -> int:
    mem = []
    faults = 0
    for p in pages:
        if p not in mem:
            faults += 1
            if len(mem) == frames:
                mem.pop(0)
            mem.append(p)
    return faults

def simulate_lru(pages: list[int], frames: int) -> int:
    mem = []
    faults = 0
    for p in pages:
        if p in mem:
            mem.remove(p)
            mem.append(p)
        else:
            faults += 1
            if len(mem) == frames:
                mem.pop(0)
            mem.append(p)
    return faults

def simulate_optimal(pages: list[int], frames: int) -> int:
    mem = []
    faults = 0
    for i, p in enumerate(pages):
        if p not in mem:
            faults += 1
            if len(mem) < frames:
                mem.append(p)
            else:
                future = pages[i + 1:]
                victim = max(
                    mem,
                    key=lambda x: future.index(x) if x in future else float("inf")
                )
                mem[mem.index(victim)] = p
    return faults

def build_belady_check() -> dict:
    ref = [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5]
    f3 = simulate_fifo(ref, 3)
    f4 = simulate_fifo(ref, 4)
    assert f3 == 9 and f4 == 10, f"Unexpected Belady counts: {f3}, {f4}"
    return {
        "source": "DETERMINISTIC TRACE · BELADY REF",
        "q": f"For reference string {ref} under FIFO, how do page faults compare between 3 frames and 4 frames?",
        "options": [
            f"3 frames: {f3} faults; 4 frames: {f4} faults (Belady's anomaly)",
            f"3 frames: {f4} faults; 4 frames: {f3} faults",
            f"Both produce {f3} faults",
            f"Both produce {f4} faults"
        ],
        "answer": 0,
        "why": f"Exact trace execution yields {f3} faults with 3 frames and {f4} faults with 4 frames—the classic Belady's anomaly witness."
    }

if __name__ == "__main__":
    print(json.dumps(build_belady_check(), indent=2))
