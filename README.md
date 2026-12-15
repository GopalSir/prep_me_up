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
prep_me_up/
├── index.html            # App shell, inspector, phone dock + quiz bar, recall modal, loading/empty/error overlay
├── style.css             # Utility Dark tokens & responsive layout
├── app.js                # Spring graph engine, objective checks, 3-day rolling recall, live mode
├── data.js               # GATE CSE Operating Systems graph, `q` prompts & checks
├── CLAUDE.md             # AI contributor guardrails (Anti-Slop + Zero Hallucination)
├── CONTRIBUTING.md       # How to add subjects & submit verified PYQs
├── pipeline/             # verified_pyqs.json (source of every check), validator, sync_checks.py,
│                         # unverified_checks.json (removed checks + leads), trace generator
└── spec/                 # Original requirements bundle, kept as delivered
    ├── docs/requirements/PRD.md
    ├── docs/architecture/{SYSTEM_ARCHITECTURE,UI_DESIGN_SYSTEM}.md
    ├── docs/methodology/{ZERO_HALLUCINATION_PIPELINE,SPACED_RECALL_ENGINE}.md
    ├── docs/implementation/IMPLEMENTATION_PLAN.md
    └── …reference build files
```

## Known Gaps

- **Question coverage:** 8 of the 15 concept nodes have a verified check (see `pipeline/verified_pyqs.json`). The other 7 had checks in the original bundle that could not be matched to a real single-answer GATE (2007+) or ISRO question; they were removed and are logged with the closest real source in `pipeline/unverified_checks.json`. Three of those leads are multiple-select questions, which the app does not support yet.
- **How checks were verified:** each record was matched to its GATE Overflow page and the accepted answer there, cross-checked against Testbook / GeeksforGeeks answer listings. The official answer-key PDFs were not opened. Stems are paraphrased (`"wording": "paraphrased"`); options and keys match the original.
- **Phase 4 roadmap** (`spec/docs/implementation/IMPLEMENTATION_PLAN.md`) is not started: multi-subject registry, progress export/import, CI validation, offline service worker.

## Validating Questions Before Contributing

```bash
python3 pipeline/ingest_pyq.py              # validate pipeline/verified_pyqs.json
python3 pipeline/sync_checks.py             # write the verified checks into data.js
python3 pipeline/sync_checks.py --check     # fail if data.js has drifted (for CI)
python3 pipeline/generate_deterministic_traces.py
```

`check` objects in `data.js` are generated. To add or fix a question, edit `pipeline/verified_pyqs.json` (one record per node `id`, with its GATE Overflow ID) and run `sync_checks.py`.
