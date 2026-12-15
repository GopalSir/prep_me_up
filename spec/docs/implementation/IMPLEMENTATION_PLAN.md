# Detailed Close-Out & Roadmap Implementation Plan

## Phase 1: Unified Core Workspace (Completed in v1.0)
- **Objective:** Merge Concept Map Graph Explorer, Verified Objective Checks, and 1-on-1 Live Guided Mode into one static zero-build web application.
- **Deliverables:**
  - `index.html`, `style.css`, `app.js` implementing spring-damped graph navigation, `Fit All` (`F`) overview camera, and responsive desktop inspector + mobile touch sheet.
  - Mode toggle (`Self-Test Map` vs `1:1 Guided`) preserving live tutoring workflows alongside solo self-testing.
- **Verification:** Tested across desktop keyboard navigation (`Enter`, `Arrows`, `1-4`, `R`, `F`) and mobile viewport (`375x812`) touch gestures.

## Phase 2: 3-Day Rolling Window Recall & `localStorage` Engine (Completed in v1.0)
- **Objective:** Eliminate the 48–72 hour forgetting cliff without introducing login friction or overwhelming flashcard backlogs.
- **Deliverables:**
  - `localStorage` persistence (`gate_explorer_progress_v1`) recording `studiedAt`, `lastReviewedAt`, and `status` (`untested`, `passed`, `weak`).
  - Priority-weighted `getRollingRecallPool()` selecting the top 2 questions from the last 72 hours of study activity.
  - Dedicated 2-Question Pulse modal (`R` shortcut) with direct `Locate on map` jump links.

## Phase 3: Zero-Hallucination Ingestion Pipeline (Completed in v1.0)
- **Objective:** Guarantee 100% factual accuracy for all GATE questions and traces.
- **Deliverables:**
  - `pipeline/schema.json` enforcing official IIT exam metadata and GATE Overflow IDs.
  - `pipeline/ingest_pyq.py` automated validator/compiler.
  - `pipeline/generate_deterministic_traces.py` exact algorithmic trace generator for page replacement & scheduling numericals.

## Phase 4: Multi-Subject Expansion & Public Cloud Deployment (Next Steps)
1. **Multi-Subject Registry (`subjects/`):**
   - Split `data.js` into modular subject files (`subjects/os.js`, `subjects/cn.js`, `subjects/dbms.js`, `subjects/coa.js`, `subjects/toc.js`) with a lightweight subject switcher dropdown in `#inspector` and `#topbar`.
2. **Progress Export / Import (JSON Portability):**
   - Add a 1-click `Export Progress` / `Import JSON` button in the inspector so students switching devices can transfer their `localStorage` mastery state without needing a backend database.
3. **GitHub Actions CI Validation Gate:**
   - Add `.github/workflows/validate-pyqs.yml` running `python3 pipeline/ingest_pyq.py` on every pull request so community contributors can safely expand the question bank with zero hallucination risk.
4. **Cloud Edge Hosting & PWA Offline Cache:**
   - Add a minimal `sw.js` Service Worker caching `index.html`, `style.css`, `app.js`, and `subjects/*.js` so students on trains or low-connectivity mobile networks get instant offline loading.
