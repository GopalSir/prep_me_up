# CLAUDE.md — Project Engineering & Design Guardrails

GATE Concept Explorer: a zero-build static web app (`index.html`, `style.css`, `app.js`, `data.js`) for GATE CSE concept refreshers, verified objective checks, a 3-day rolling recall pulse and a 1:1 live guided mode. Most students use it on phones.

- `spec/` is the original requirements bundle (PRD, architecture, methodology, plan, plus the reference build it shipped with). Treat it as read-only. When the code and `spec/docs/` disagree, the spec wins unless the user says otherwise.
- `pipeline/` holds the provenance schema and validators for questions.
- To preview locally, run `python3 -m http.server 8770`. Live mode is `?mode=live`.
- Progress is stored in `localStorage` under `gate_explorer_progress_v1`. Seeing a node refreshes `studiedAt`, and only answering a check sets `lastReviewedAt`.

## 1. Zero-Hallucination Content Rule (Mandatory)
- **Never invent or synthesize GATE questions from LLM memory.**
- Every `check` object in `data.js` MUST originate from either:
  1. An official IIT GATE Master Question Paper + Post-Challenge Final Answer Key (2007–2026), cross-referenced with a canonical **GATE Overflow** question ID, OR
  2. A deterministic Python simulation script in `pipeline/` whose output is mathematically asserted.
- Run `python3 pipeline/ingest_pyq.py` before committing any new question nodes.
- `check` objects in `data.js` are generated from `pipeline/verified_pyqs.json` by `python3 pipeline/sync_checks.py`. Never hand-edit a check in `data.js`. Removed or unmatched checks are logged in `pipeline/unverified_checks.json`.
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
- **Palette:** base `--base: #111113`, surface `--surface: #1a1a1d`, signal accent `--accent: #ff6b3d`. The semantic `--pass`, `--warn` and `--fail` colors are allowed only as 1px hairlines and soft tints on tested states.
- **Type:** `Geist` with `-0.02em` heading tracking, and `Geist Mono` for badges, stats, keys and timestamps. `tabular-nums` is set globally.
- **Radii:** 3–4px for badges and buttons, 6px for graph nodes, 10px at most for modal and state shells.
- **States:** the full-screen `#state` overlay handles loading, empty (a subject with no subtopics) and error (data.js missing or malformed, with the exact path to the bad field). The recall modal has its own empty state. Keep all of these when adding features.
- **Zero external runtime dependencies:** keep the frontend 100% vanilla HTML/CSS/JS with no build step, so it deploys to any static host or to `public_html`.
