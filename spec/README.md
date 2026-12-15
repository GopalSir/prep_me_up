# GATE Concept Explorer & 3-Day Rolling Recall Engine

A zero-build, static, open-source active-recall learning workspace built for **GATE CSE** preparation and **1-on-1 mentored concept sessions**.

It unifies three learning loops in one keyboard-first and mobile-ready interface:
1. **Concept Map Graph Explorer** — Interactive spring-damped syllabus tree giving students the complete structural map of a subject (`Fit All` with `F`).
2. **Verified Objective Question Explorer** — 1-tap / keypress (`1`–`4`) objective checks anchored strictly to official **IIT GATE Master Papers** and **GATE Overflow** verified IDs (zero hallucinated questions).
3. **3-Day Rolling Window Recall (`localStorage`)** — Automatically tracks studied concepts and surfaces a **Daily 2-Question Pulse** (`R` key) drawn from the last 72 hours of preparation, prioritizing `weak` nodes before memory decays.
4. **1-on-1 Live Guided Mode (`?mode=live`)** — Progressive blank-slot reveal mode designed for live screen-shared tutoring sessions.

## Quickstart (Local Preview)

No `npm install`, bundler, or backend required:

```bash
python3 -m http.server 8770
# Open http://localhost:8770
# For 1-on-1 Live Guided Mode: http://localhost:8770/?mode=live
```

## Cloud Deployment (Public Static Hosting)

Upload the root files (`index.html`, `style.css`, `app.js`, `data.js`) directly to any static host:
- **Cloudflare Pages / GitHub Pages / Netlify / Vercel:** Set publish directory to `/` (root) with empty build command.
- **Shared Hosting (Hostinger `public_html`):** Upload the 4 root web files directly into `public_html/`.

## Repository Structure

```text
gate-concept-explorer/
├── index.html                                  # App shell, inspector, mobile sheet, 3-day recall modal
├── style.css                                   # Anti-Slop Utility Dark tokens & responsive layout
├── app.js                                      # Spring graph engine, objective checks, 3-day rolling recall
├── data.js                                     # Verified GATE CSE Operating Systems graph & PYQ checks
├── CLAUDE.md                                   # AI contributor guardrails (Anti-Slop + Zero Hallucination)
├── CONTRIBUTING.md                             # How to add subjects & submit verified PYQ pull requests
├── pipeline/
│   ├── schema.json                             # Strict provenance JSON schema for PYQ records
│   ├── sample_verified_pyqs.json               # Example verified GATE CSE records
│   ├── ingest_pyq.py                           # Validator & compiler rejecting unverified questions
│   └── generate_deterministic_traces.py        # Exact Python algorithm trace generator (zero LLM math)
└── docs/
    ├── requirements/
    │   └── PRD.md                              # Full Product Requirements Document & Acceptance Criteria
    ├── methodology/
    │   ├── ZERO_HALLUCINATION_PIPELINE.md      # Sourcing & verification protocol (IIT Keys + GATE Overflow)
    │   └── SPACED_RECALL_ENGINE.md             # 3-Day Rolling Window algorithm & localStorage data model
    ├── architecture/
    │   ├── SYSTEM_ARCHITECTURE.md              # State machine, tree layout, input & camera physics
    │   └── UI_DESIGN_SYSTEM.md                 # Anti-Slop Utility Dark design tokens & rules
    └── implementation/
        └── IMPLEMENTATION_PLAN.md              # Phased close-out & open-source roadmap
```

## Validating Questions Before Contributing

```bash
python3 pipeline/ingest_pyq.py pipeline/sample_verified_pyqs.json
python3 pipeline/generate_deterministic_traces.py
```
