# Contributing to GATE Concept Explorer

We welcome contributions adding new GATE CSE / DA subjects (Computer Networks, DBMS, COA, TOC, Algorithms) and verified 1-mark conceptual PYQs.

## Rules for Adding Questions
1. **Source Provenance Required:** Every question must cite the exact GATE year, marks (`1M` or `2M`), and GATE Overflow ID (e.g., `GATE CSE 2020 · 1M`).
2. **Concise Mobile-First Stems:** Favor 1-mark conceptual and edge-case trap questions that can be solved mentally in 15–30 seconds on a phone screen.
3. **Run the Validator:**
   ```bash
   python3 pipeline/ingest_pyq.py <your_file.json>
   ```
   Then add the records to `pipeline/verified_pyqs.json` and regenerate the checks in `data.js`:
   ```bash
   python3 pipeline/sync_checks.py
   ```
   Pull requests with unverified questions or AI-generated stems without official keys will be closed automatically.

## Adding a New Subject
1. Duplicate `data.js` into `subjects/<subject>.js` (e.g., `subjects/dbms.js`).
2. Ensure every node has a unique `id` slug so `localStorage` mastery progress never collides across subjects.
3. Verify keyboard (`Enter`, `Arrows`, `1-4`, `R`, `F`) and mobile viewport (`375x812`) ergonomics before opening a PR.
