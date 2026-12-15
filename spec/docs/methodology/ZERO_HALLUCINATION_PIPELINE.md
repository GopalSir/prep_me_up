# Zero-Hallucination Question Ingestion Methodology

## Core Principle
**Large Language Models must NEVER author, solve, or guess answers to technical exam questions.** LLMs are restricted strictly to structural JSON formatting when paired with an authoritative ground-truth answer key.

## 4-Tier Provenance Pipeline

### Tier 1: Official IIT GATE Master Papers & Post-Challenge Keys
- Primary source: Official GATE Organising Institute archives (`gate2027.iitm.ac.in` / IITM, IISc, IITK, IITB master PDFs from 2007–2026).
- Only **Final Post-Challenge Answer Keys** are accepted (eliminating Questions Marked to All / contested keys).

### Tier 2: GATE Overflow Community Cross-Verification
- Every ingested question is matched to its canonical **GATE Overflow** discussion ID (`gate_overflow_id`) to confirm:
  - Exact syllabus tag mapping (e.g., `OS -> CPU Scheduling -> Round Robin`).
  - Zero typographical ambiguities in options or symbols.
  - Community-vetted concise explanation (`canonical_explanation`).

### Tier 3: Constrained Schema Validation (`pipeline/ingest_pyq.py`)
Before any question reaches `data.js`, it must pass automated Python validation against `pipeline/schema.json`:
- `verification_status` must equal `"VERIFIED_OFFICIAL_KEY"`.
- `year` must fall within `2007..2026`.
- `options` must contain 2–4 unique strings and `0 <= answer_index < len(options)`.
- Automated scan blocks placeholder or uncertainty language (`"TODO"`, `"probably"`, `"uncertain"`).

### Tier 4: Deterministic Algorithmic Simulation (`pipeline/generate_deterministic_traces.py`)
For algorithmic trace questions (FIFO/LRU/Optimal page replacement, FCFS/SJF/SRTF/RR Gantt metrics, SCAN/C-SCAN seek distances), Python simulators execute the exact textbook algorithm and assert invariants before emitting JSON.
