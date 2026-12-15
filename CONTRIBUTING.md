# Contributing to GATE Concept Explorer

Contributions that add GATE CSE / DA subjects (Computer Networks, DBMS, COA, TOC, Algorithms) or improve the question bank are welcome.

## Adding or changing questions

1. **Real questions only.** Every record in `pipeline/questions.json` must be a real past-year question with a `source_url` pointing to its page on questions.examside.com or gateoverflow.in, plus `source_exam`, `year`, `paper_set` (if any) and `marks`. Never write or "generate" a question.
2. **One per level.** Each node in `pipeline/graph.json` has exactly one `easy`, one `medium` and one `hard` record:
   - Easy: one-step conceptual recall.
   - Medium: a short calculation or a trap.
   - Hard: a multi-step simulation or 2-mark reasoning.
3. **Types.** `MCQ` (answer = option index), `MSQ` (answer = list of indices) or `NAT` (answer = number, with `tolerance`).
4. **Wording.** Reword the stem in your own words but keep every number, code line and statement list. Keep the options, their order and the key exactly as in the paper. Write your own explanation; do not copy one.
5. **Skip** questions whose key is disputed, depends on an unstated assumption, or needs a figure that cannot be written as text.
6. **Verify and build:**
   ```bash
   python3 pipeline/ingest_pyq.py
   python3 pipeline/verify_answers.py     # add a check here for any computable question
   python3 pipeline/build_data.py
   ```
   Pull requests whose `data.js` is out of date (`build_data.py --check`) or whose questions lack a source will be closed.

## Adding a new subject

1. Create a concept tree like `pipeline/graph.json`, using a unique `id` on every node so saved progress never collides.
2. Add three questions per node as above.
3. Check keyboard (Enter, arrows, Tab, 1–4) and run the render check in `DEPLOY.md` before opening a PR.
