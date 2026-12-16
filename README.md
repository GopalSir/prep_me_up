# GATE Concept Explorer: GATE CSE 2026

A zero-build, static study app for the core subjects of **GATE CSE**. The map starts at a GATE CSE 2026 card that branches into each subject. Students walk the syllabus as a concept graph and, on any node, press **Tab** to pull up a real past-year question. Each further press steps from Easy to Medium to Hard, and the fourth press hides it. Recall is built in: on a new day the map opens only after two questions from the last 48 hours of exploration.

## How it works

- **Concept graph:** by default the map shows topic names only. The map covers all nine core GATE CSE subjects in about 1,230 concept cards: Operating Systems, Digital Logic, Computer Organization, Programming & Data Structures, Algorithms, Theory of Computation, Compiler Design, Databases and Computer Networks. The topic list follows the GATE Overflow subject-wise PYQ books, so every topic tagged there has a node, and every topic goes down to its atomic concepts (Addressing Modes → Immediate, Direct, Indirect, …). Enter opens a node, ←/→ move between siblings (past the edge goes up), ↑ goes to the parent.
- **Tab questions:** every node has three real GATE CSE questions (Easy, Medium, Hard). Keys 1–4 answer single-answer questions and toggle multi-select ones (Enter checks); numerical questions take a typed answer. On phones, the **Q** button does what Tab does.
- **First-layer hint:** the first time you reach a top-level topic, a popup explains Tab/Q.
- **Recall gate:** on a new day, if you explored nodes in the last 48 hours (before today), you must answer 2 random questions from them before the map loads. It runs automatically; there is no manual Recall button.
- **1:1 live mode** (open the page with `?mode=live`): children appear as blank slots until revealed, for screen-shared tutoring.

## Run it

```bash
python3 -m http.server 8770
# open http://localhost:8770   (live mode: http://localhost:8770/?mode=live)
```

Before deploying, follow [DEPLOY.md](DEPLOY.md). To deploy, upload `index.html`, `style.css`, `app.js` and `data.js` to any static host, for example Hostinger `public_html/`, GitHub Pages or Netlify.

## Question bank

All 84 questions come from GATE CSE papers (2004–2025). Each links to its page on [examside](https://questions.examside.com/past-years/gate/gate-cse/operating-systems), where the original paper wording and the community-verified answer appear.

- Question text is reworded; data, code, options and keys follow the original paper. Explanations are our own.
- `pipeline/verify_answers.py` recomputes 41 of the 84 answers (every scheduling, paging, TLB, page-replacement, disk, inode, fork and race-condition numerical) by simulation. The other 43 are conceptual and were checked by reasoning against the source key.
- Questions with a disputed key or a missing figure were left out.

## Repository structure

```text
prep_me_up/
├── index.html                 # App shell: top bar, graph stage, Tab hint, recall dialog, dock, states
├── style.css                  # Utility Dark tokens and components
├── app.js                     # Spring graph engine, Tab questions, recall gate, live mode
├── data.js                    # GENERATED from pipeline/graph.json + pipeline/questions.json
├── CLAUDE.md                  # Contributor guardrails (interaction contract, zero hallucination, design)
├── CONTRIBUTING.md
├── pipeline/
│   ├── graph.json             # Concept tree: id, tag, term, note, q prompt, children
│   ├── questions.json         # One easy/medium/hard question per node, with source_url
│   ├── schema.json            # Record format for questions.json
│   ├── ingest_pyq.py          # Validator: schema, answer shape, full coverage
│   ├── verify_answers.py      # Recomputes numerical/algorithmic answers by simulation
│   ├── build_data.py          # Writes data.js (--check fails if it is stale)
│   └── generate_deterministic_traces.py
└── spec/                      # Original requirements bundle, kept as delivered (partly superseded)
```

## Changing content

```bash
python3 pipeline/ingest_pyq.py         # validate questions.json against graph.json
python3 pipeline/verify_answers.py     # recompute every computable answer
python3 pipeline/build_data.py         # regenerate data.js
```

Edit `pipeline/graph.json` to change the concept tree and `pipeline/questions.json` to change questions. Never edit `data.js` by hand.

## Known gaps

- Answers were checked against examside's answer and our own derivation, not against the official answer-key PDFs.
- Every topic is on the map, but only topics with three verified past-year questions open a question on Tab; the rest show a "no question yet" note until theirs are added. The multi-subject registry, progress export/import, CI and offline service worker from `spec/docs/implementation/IMPLEMENTATION_PLAN.md` are not started.
