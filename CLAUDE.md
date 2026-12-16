# CLAUDE.md — Project Engineering & Design Guardrails

GATE Island: a zero-build static web app (`index.html`, `style.css`, `app.js`, generated `data.js`, vendored `vendor/qrcode.js`). The GATE CSE syllabus (9 core CS subjects; no engineering maths or aptitude) is one archipelago of hex tiles drawn on a canvas: one island per subject, one cluster per chapter, one tile per concept. Most students use it on phones.

- **Interaction contract** (keep it):
  - Island: one-finger pan, pinch/wheel zoom, and a single Recenter button. Tapping a far-away island flies to it. Tapping a tile opens a bottom sheet (a right panel at ≥900px) with three tiers, always written in full: Easy (concept check), Medium (trap check) and Hard (a real past-year question, only where one exists). Clearing a tier lights the tile: unvisited dark slate → soft lit → crisp mid-tone → raised with an orange glow.
  - Tabs, in this order: Challenge (the app opens on it, unless the URL carries an incoming challenge, which opens its start screen), Island, Solve (one big "Start N questions" button with last time's settings; subjects, Easy/Medium/Hard and 5/10/20 sit behind "Change"), and Recall (lists the concepts waiting and when each opens, e.g. "3 ready tomorrow"; 2 questions from answers 6–48 h old, wrong ones first, else the weakest tiles; once a day, with a dot on the tab when due; with nothing waiting it offers one question on the spot). Challenge leads with "Challenge a friend" and one tap to the QR, shown as an exam hall ticket with the setter's name; the link carries the question ids; the friend sees only their own score; no backend.
  - Question screen: options sit in the lower half; tapping inks the bubble; right = tick + score bump in under 400 ms; wrong = red pen circles the right answer, then the explanation. Progress is a strip of bubbles. The end screen is a card with the red-pen score and the filled strip, made to be screenshotted.
- **Every question is solvable in the head in 15–30 seconds.** No pen-and-paper numericals in Concept/Trap Checks.
- Progress is stored in `localStorage` under `gate_island_v1`: `{ n: {nodeId: {c, t, p, r, w, at}}, q: {questionId: 1}, log, days, solve, chal, flags }`. Question ids are FNV-1a hashes of `node:concept`, `node:trap` and `node:pyq:level`, and challenge links depend on them, so never change the hashing.
- `spec/` is the original requirements bundle. It is read-only and superseded by the contract above.
- To preview locally, run `python3 -m http.server 8770`.
- Before every push to `main`, follow `DEPLOY.md` (render check must report 0 problems).
- `index.html` loads every script and stylesheet with a `?v=` version tag. Bump it on every release, or phones keep a cached old script.

## 1. Zero-Hallucination Content Rule (Mandatory)
- **Past-year questions are real.** Never invent or synthesize a PYQ from LLM memory. Every Past-year question has a `source_url` to its page on examside (questions.examside.com) or GATE Overflow.
- **Concept and Trap Checks** (`pipeline/checks/*.json`, one of each per node) are written for this project. They are never labelled with an exam source. Each has exactly 4 options (MCQ/MSQ) or a numeric answer (NAT) and states any convention its key depends on. They pass `pipeline/checks.py` and a blind re-solve (`checks.py blind` then `checks.py compare`) before they ship. Every node must keep both.
- `data.js` is GENERATED. Concept tree: `pipeline/graph.json`. PYQs: `pipeline/questions.json` (exactly one easy, one medium and one hard per node, or none). The concept tree covers every topic in the GATE Overflow subject-wise PYQ books, and every topic goes down to its atomic concepts: a node is a leaf only when it is one concept. Tile titles stay short (no word over 12 letters unless hyphenated). Build with `python3 pipeline/build_data.py`; never hand-edit `data.js`.
- Before committing question changes, run `python3 pipeline/checks.py` and all three:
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
This project's own look, chosen by the owner, overrides the generic options in 2.1–2.3 (including their monospace labels).
- **System: an OMR answer sheet filled in with a blue ballpoint.** No dark theme anywhere except the map canvas itself, which keeps its own drawing (dark water, hex tiles, its own font stack in `getFont()`).
- **Colour (tokens in `:root` of `style.css`):** paper `--paper: #fffefb`; OMR pink `--print` for everything printed (rules, bubbles, letters, labels, buttons); ballpoint blue `--pen` for anything the student does (filled bubbles, typed answers, their name, the active tab); red pen `--pen-red` for wrong; green pen `--pen-green` for right; `--type` for body text.
- **Type:** one family, Anek Latin, self-hosted in `vendor/fonts/` (SIL OFL). Hierarchy comes from its width (`font-stretch` 75–125%) and weight only. `tabular-nums` is set globally.
- **Shapes:** OMR bubbles for every choice (they fill with zigzag ink when picked), square printed boxes for write-ins and checkboxes, double pink rules under headings, 2px radius at most on buttons.
- **Banned:** near-black backgrounds (outside the map), orange, monospace, all-caps labels, grey subtitles under headings, thin-bordered rounded boxes, blur.
- **Motion:** ink 160 ms, pen marks 170 ms, the red loop 380 ms; a right answer finishes in under 400 ms. `prefers-reduced-motion` turns all of it off.
- **States:** the `#crash` banner reports any uncaught error. Recall has a nothing-waiting state (offers one question), a waiting list, and ready-now. A tile with no questions says so, and so does a challenge link with unknown ids. Keep all of these when adding features.
- **Zero external runtime dependencies:** keep the frontend 100% vanilla HTML/CSS/JS with no build step for the site itself, so it deploys to any static host or to `public_html`.
