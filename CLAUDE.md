# CLAUDE.md — Project Engineering & Design Guardrails

GATE Concept Explorer: a zero-build static web app (`index.html`, `style.css`, `app.js`, `data.js`). Students walk a concept graph of the GATE CSE syllabus (root card GATE CSE 2026, one branch per core CS subject; no engineering maths or aptitude) and press **Tab** on any node to cycle its past-year question through Easy → Medium → Hard → hidden. Most students use it on phones.

- **Interaction contract** (keep it): Enter opens a node or goes deeper; ←/→ move between siblings, and past either edge go up to the parent; ↑ goes up. Tab cycles the focused node's question; Shift+Tab goes back. Keys 1–4 answer (or toggle, for multi-select), Enter checks multi-select, digits type numerical answers. Moving focus closes the open question. On touch, the Q button in the dock does what Tab does.
- **First-layer hint:** the first time a student reaches a depth-1 node, a popup explains Tab (Q on phones). It stays until the student uses Tab/Q or closes it once.
- **Recall gate:** on a new calendar day, if any node was explored (focused) before today and within the last 48 hours, and recall has not been done today, 2 random questions from those nodes must be answered before the map is usable. It runs automatically; there is no manual Recall button.
- **No side pane:** the graph is the whole workspace. Do not reintroduce the inspector sidebar.
- **Cards show the topic name only.** No notes, tags, counts, pips or key hints on nodes by default; a question appears only after Tab/Q. The `q` prompt shows only in 1:1 live mode.
- `spec/` is the original requirements bundle (PRD, architecture, methodology, reference build). It is read-only and partly superseded by the interaction contract above.
- To preview locally, run `python3 -m http.server 8770`. Live mode is `?mode=live`.
- Before every push to `main`, follow `DEPLOY.md` (render check must report 0 problems).
- The map shows only the focus's neighbourhood (path from the root, the focus's siblings when the row fits, the focus's children once open) so every card fits on screen; never draw a half-cut card or a card without its parent edge.
- `index.html` loads `style.css`, `data.js` and `app.js` with a `?v=` version tag. Bump it on every release, or phones keep a cached old script that no longer matches the page.
- Progress is stored in `localStorage` under `gate_explorer_progress_v2`: per node `{ seen, studiedAt, q: { easy|medium|hard: { status, at } } }` plus `meta.lastRecall` and `meta.tabHintSeen`.

## 1. Zero-Hallucination Content Rule (Mandatory)
- **Never invent or synthesize questions from LLM memory.** Every question is a real past-year question with a `source_url` to its page on examside (questions.examside.com) or GATE Overflow.
- `data.js` is GENERATED. Concept tree: `pipeline/graph.json`. Questions: `pipeline/questions.json` (exactly one easy, one medium and one hard per node, or none yet: a pending topic shows an explicit "no question yet" note on Tab). The concept tree covers every topic in the GATE Overflow subject-wise PYQ books; never drop a topic because its questions are not ready. Every topic goes down to its atomic concepts (for example Addressing Modes → Immediate, Direct, Indirect, …): a node is a leaf only when it is one concept, never a chapter or a list. Card titles stay short (no word over 12 letters unless hyphenated) because the card shows only the title. Build with `python3 pipeline/build_data.py`; never hand-edit `data.js`.
- Before committing question changes, run all three:
  1. `python3 pipeline/ingest_pyq.py` (schema, coverage, answer shape)
  2. `python3 pipeline/verify_answers.py` (recomputes every numerical/algorithmic answer by simulation; add a check for any new computable question)
  3. `python3 pipeline/build_data.py --check`
- Tables in a stem are lines of `|`-separated cells (first line is the header, no `;(){}=` in rows); the app draws them as tables. Write NOT as a prime (`X'`).
- Question stems are reworded in our own words with all data, code and statement lists kept; options, their order and the key follow the original paper. Explanations are written for this project, never copied from the source site.
- Exclude questions whose key is disputed or depends on an unstated assumption (e.g. GATE 2015-2 Q on 6 resources, GATE 2015-1 SCAN distance, GATE 2004 two-level TLB timing), and questions whose data lives only in a figure we cannot reproduce in text.
- Difficulty: Easy = one-step conceptual recall; Medium = a short calculation or a trap; Hard = multi-step simulation or 2-mark reasoning.
- Concept text (`term`, `note`, and the `q` prompts on parent nodes) is refresher material, not a PYQ. Keep it textbook-accurate and never label it with an exam source.

## 2. UI/UX Design Rules (Anti-Slop)

Never use default AI SaaS aesthetics (purple/blue gradients, Inter-only typography, bubbly `rounded-2xl` cards, symmetrical 3-column bento grids, or gratuitous icons). Follow these rules strictly:

### 2.1 Aesthetic Anchor & Color
- Commit to one concrete design system per project before writing code:
  - **Utility Dark (Linear / Raycast / Geist):** Muted slate surfaces, `1px` hairline borders, subtle inner highlights, zero drop shadows, high-density layout.
  - **Tactile Hardware (Teenage Engineering / Braun):** Off-white/warm grey (`#F4F4F0`), crisp black ink, stark functional orange/red accent, exposed grid lines, monospace labels.
  - **Editorial Light (Stripe / Notion):** Warm paper whites (`#FBFBFA`), high-contrast serif/sans pairings, generous vertical breathing room.
- **3-color max palette:** 1 neutral base, 1 surface, 1 sharp functional accent. Never use `#000000` pure black or neon/indigo gradients.

### 2.2 Typography
- Pair a characterful heading font (`Geist`, `Plus Jakarta Sans`, `Instrument Serif`, or `Space Grotesk`) with a monospace font (`Geist Mono` or `JetBrains Mono`) for numbers, timestamps, tags, and metadata.
- Apply tight letter-spacing (`-0.02em`) on headings and `tabular-nums` on all numeric data.

### 2.3 Surfaces, Spacing & Components
- **Kill card bloat:** Do not wrap every section in shadowed, bordered cards (`rounded-2xl shadow-lg`). Separate content with whitespace, tonal background shifts, and `1px` hairlines (`border-zinc-200` / `border-white/10`).
- **Tight radii:** Use Shadcn UI **New York** density. Reserve `rounded-xl` for outer shells only; keep inner controls sharp (`rounded-md` or `rounded-sm`).
- **Asymmetric layouts:** Avoid repetitive 3-column grids. Vary visual weight (e.g., dense primary workspace + compact inspector sidebar).

### 2.4 Iconography & Microcopy
- Never place icons beside every heading or list item; use them only where they add functional clarity.
- Write terse, concrete UI copy. Ban marketing fluff ("Supercharge", "Seamless", "Unlock the power of").

### 2.5 Implementation Workflow
- **Tokens first:** Define CSS variables for spacing, radii, colors, and typography before building components. If given a reference screenshot, extract its exact tokens first.
- **Realistic data:** Never use artificial 3-word placeholder strings. Populate views with irregular, domain-accurate text, real timestamps, and explicit empty, loading, and error states.

### 2.6 How this project applies them
- **System:** Utility Dark (Linear / Raycast / Geist).
- **Tokens:** every value lives in the `:root` block at the top of `style.css` (colours, 4px spacing steps, radii, type scale, motion). Add a token before using a new value.
- **Palette:** base `--base: #111113`, surface `--surface: #1a1a1d`, signal accent `--accent: #ff6b3d`. The semantic `--pass` and `--fail` colours appear only as 1px hairlines and soft tints on answered states (options, E/M/H pips, the explanation rule).
- **Type:** `Geist` with `-0.02em` heading tracking, and `Geist Mono` for labels, pips, keys, sources and stats. `tabular-nums` is set globally.
- **Radii:** 2–3px for pips, keys and options, 6px for graph nodes, 10px at most for the hint, recall and state shells.
- **Layout:** the graph fills the screen. An open question widens its node card (up to 420px) instead of opening a panel. Keyboard devices get a one-line status bar; touch devices get the docked controls.
- **States:** the full-screen `#state` overlay handles loading, empty (a subject with no subtopics) and error (data.js missing or malformed, with the exact path to the bad field). The recall dialog has its own empty state. Keep all of these when adding features.
- **Zero external runtime dependencies:** keep the frontend 100% vanilla HTML/CSS/JS with no build step for the site itself, so it deploys to any static host or to `public_html`.
