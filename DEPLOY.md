# Deploy checklist

Run through this before every push to `main` (the live site deploys from `main`).

## 1. Content (only if questions or the concept tree changed)

```bash
python3 pipeline/checks.py            # Concept/Trap Checks: 0 errors, every node covered
python3 pipeline/ingest_pyq.py        # past-year questions: schema, answer shape
python3 pipeline/verify_answers.py    # recomputes every numerical PYQ answer
python3 pipeline/build_data.py        # then: python3 pipeline/build_data.py --check
```

## 2. Rendering

```bash
node tools/render_check.js            # 3 phone sizes + desktop, every node and tier (about 30 s)
node tools/render_check.js --quick    # one phone + desktop, every 7th node
```

It must end with `0 problem(s)`. It fails on:

- any JavaScript or console error;
- a node without a tile, or two overlapping tiles;
- a sheet that overflows or runs off screen;
- an opened tile outside the visible map;
- a tier with no question, an overflowing option, or no verdict after answering;
- a Solve round, Recall or Challenge that does not run;
- a challenge link that does not replay the same set in a fresh browser.

On failure it saves `render-fail-N.png` in the repo root (ignored by git). It needs Node 18+ and Playwright.

## 3. Cache version

In `index.html`, bump the `?v=` tag on every script and stylesheet:

```bash
V=$(date -u +%Y%m%d%H%M); sed -i -E "s/\?v=[0-9]+/?v=$V/g" index.html
```

Without it, phones keep a cached old `app.js` and show "Something broke".

## 4. After deploying

- Open the live site on a phone and reload once.
- Tap an island, open a tile, answer its Concept Check and watch the tile light up.
- Create a challenge and open its link on a second device.
- If you see "Something broke", check step 3, then purge the Hostinger cache (hPanel → Performance / Cache).
