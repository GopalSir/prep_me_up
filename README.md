# GATE Island: GATE CSE 2027

A zero-build, static study game for the nine core **GATE CSE** subjects. The whole syllabus is one archipelago of hex tiles: one island per subject, and one tile per concept (about 1,230 tiles). Tap a tile and answer a question on it to light it up. Your progress stays in your own browser; there is no login and no server.

## How it works

The app looks like an OMR answer sheet filled in with a blue ballpoint. It opens on **Challenge**; the tabs are Challenge, Island, Solve and Recall.

- **Challenge:** type your name once, then one tap makes a QR code and link, shown as an exam hall ticket with your name on it. A friend plays the same questions and sees their own score; the end screen is a card with the score circled in red pen and the filled bubble strip, made for sharing. There is no backend.
- **Island:** the whole syllabus is one archipelago of hex tiles, one per concept. Tap a tile and answer its Easy (concept check), Medium (trap check) or Hard (real past-year question, where one exists) question to light it up.
- **Solve:** one big "Start 10 questions" button with last time's settings. Subjects, level (Easy / Medium / Hard) and count sit behind "Change".
- **Recall:** lists the concepts waiting and when each opens ("3 ready tomorrow"). Two questions a day from answers 6–48 hours old, wrong ones first. With nothing waiting, it offers a question right there.
- **Answering:** tap a bubble and it inks in. Right: a green tick and the score moves. Wrong: red pen circles the right answer, then the explanation appears. Every question is answerable in your head.

Progress is kept in `localStorage` under `gate_island_v1`.

## Run it

```bash
python3 -m http.server 8770
# open http://localhost:8770
```

Before deploying, follow [DEPLOY.md](DEPLOY.md). To deploy, upload `index.html`, `style.css`, `app.js`, `data.js` and the whole `vendor/` folder (QR code and fonts) to any static host, such as Hostinger `public_html/`.

## Questions

There are two kinds of question, and the app labels each one.

- **Concept Check and Trap Check:** 2,458 questions written for this project, one of each per concept. They live in `pipeline/checks/*.json`.
  - `pipeline/checks.py` enforces their format: 4 options, no "all/none of the above", MCQ/MSQ/NAT answer shape, and full coverage.
  - Each subject was solved again blind, without seeing the keys, and compared with the keys. That pass found no wrong keys and rewrote 2 ambiguous items.
  - These are not past-year questions and are never labelled with an exam source.
- **Past-year:** 177 real GATE CSE questions, each with a `source_url` to its examside or GATE Overflow page. Stems are reworded, while options and keys follow the original paper. `pipeline/verify_answers.py` recomputes every computable answer by simulation.

## Repository structure

```text
prep_me_up/
├── index.html            # Shell: map canvas, top bar, sheet, panels, tab bar
├── style.css             # Utility Dark tokens and components
├── app.js                # Hex layout, canvas renderer, sheet, Solve / Recall / Challenge
├── data.js               # GENERATED: never edit by hand
├── vendor/qrcode.js      # qrcode-generator 1.4.4 (MIT), for challenge QR codes
├── vendor/fonts/         # Anek Latin (SIL OFL 1.1, licence in OFL.txt)
├── tools/render_check.js # Pre-deploy check (see DEPLOY.md)
└── pipeline/
    ├── graph.json        # Concept tree
    ├── checks/*.json     # Concept and Trap Checks, two per node
    ├── checks.py         # Validator for checks/ (also: blind export and compare)
    ├── questions.json    # Past-year questions with source_url
    ├── ingest_pyq.py     # Validator for questions.json
    ├── verify_answers.py # Recomputes numerical PYQ answers
    └── build_data.py     # Writes data.js (--check fails if it is stale)
```

## Changing content

```bash
python3 pipeline/checks.py           # Concept/Trap Checks
python3 pipeline/ingest_pyq.py       # past-year questions
python3 pipeline/verify_answers.py
python3 pipeline/build_data.py       # regenerate data.js
```

## Known gaps

- Only 59 concepts have a past-year question so far (Operating Systems, Digital Logic and Computer Organization). Every other tile has the Concept and Trap tiers only.
- The Concept and Trap Checks were written and blind-checked by AI. Expect the odd wording problem; report one and it gets fixed in `pipeline/checks/`.
- Challenge scores are not collected anywhere. Each player sees only their own score.
