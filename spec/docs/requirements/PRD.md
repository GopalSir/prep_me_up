# Product Requirements Document (PRD)

## 1. Problem Statement
Competitive exam aspirants (specifically GATE CSE/DA) face two recurring failures with existing study tools:
1. **Fragmented Recall & Syllabus Blindness:** Static PDFs and linear question banks hide how subtopics connect conceptually, while pure mind-maps allow passive reading without testing retention.
2. **The 48–72 Hour Forgetting Cliff:** Students study a concept today, feel confident, and forget subtle edge cases two days later because they lack a friction-free daily retrieval loop.
3. **Question Hallucination Distrust:** AI-generated quiz apps frequently produce subtle mathematical or conceptual errors, destroying student trust.

## 2. Target User Personas
- **Persona A — Solo Mobile-First Aspirant:** Studies on Android/iOS during commutes or short breaks; needs a fast visual map of a subject, 15-second verified concept checks, and an automatic 2-question daily recall habit without account signups.
- **Persona B — 1-on-1 Mentor / Tutor:** Conducts live screen-shared guidance sessions; needs progressive blank-slot reveal mode (`?mode=live`) to prompt students verbally before revealing sub-concepts.

## 3. Core Functional Requirements

### FR-1: Interactive Concept Map Graph Explorer
- Render hierarchical subject concepts as a tidy top-down tree with critically damped spring animations (`SPRING_K = 140`).
- Support keyboard navigation (`Enter`, `ArrowLeft/Right/Up/Down`, `Home`), touch gestures (tap, swipe, pinch-to-zoom), and `Fit All` (`F`) overview scaling.
- Visually encode node mastery states (`untested`, `passed`, `weak`) via restrained 1px hairlines.

### FR-2: Verified Objective Question Explorer
- Attach 1-mark conceptual GATE PYQs (`check` objects) directly to concept nodes.
- Display source provenance badge (`GATE CSE <Year> · <Marks>`), stem, 2–4 options (`1`–`4` hotkeys), immediate correctness feedback, and canonical explanation (`why`).

### FR-3: 3-Day Rolling Window Recall Engine (`localStorage`)
- Persist per-node telemetry (`seen`, `status`, `studiedAt`, `lastReviewedAt`) in `localStorage` under `gate_explorer_progress_v1`.
- Maintain a **72-hour (3-day) sliding window** of studied concepts.
- Surface a **Daily 2-Question Pulse** (`R` key or top pill button) ranked by weakness and elapsed time since last review.

### FR-4: 1-on-1 Live Guided Mode
- Toggleable via UI switcher or `?mode=live` query string.
- Masks child sub-concepts as dashed blank slots until the mentor triggers staggered card-flip reveal.

## 4. Non-Functional & Acceptance Criteria
- **Zero Hallucinations:** 100% of questions validated against official IIT answer keys or deterministic Python simulators.
- **Anti-Slop UI:** Strict adherence to Utility Dark tokens (`#111113` base, `#1a1a1d` surface, `#ff6b3d` accent, `Geist` + `Geist Mono`).
- **Zero-Backend Cloud Deployability:** Pure static HTML/CSS/JS deployable to any CDN or shared host with zero build step.
