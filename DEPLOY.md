# Deploy checklist

Run through this before every push to `main` (the live site deploys from `main`).

## 1. Content (only if questions or the concept tree changed)

```bash
python3 pipeline/ingest_pyq.py        # schema, coverage, answer shape
python3 pipeline/verify_answers.py    # recomputes every numerical answer
python3 pipeline/build_data.py --check
```

## 2. Rendering

```bash
node tools/render_check.js            # full: 3 phone sizes + desktop, every node, every question level
node tools/render_check.js --quick    # 360x640 phone + desktop, about 4 minutes
```

It must end with `0 problem(s)`. It walks every node, closed and open, and fails on:

- any JavaScript error;
- a card cut by the screen edge (half a title visible);
- a title wider than its card;
- two cards overlapping;
- the focused card under the top bar or the bottom dock / status bar;
- a card with no visible edge to its parent, or an edge that does not join two visible cards.

On failure it saves `render-fail-N.png` screenshots in the repo root (ignored by git).
Needs Node 18+ and Playwright: `npm install playwright && npx playwright install chromium`.

## 3. Cache version

In `index.html`, bump the `?v=` tag on `style.css`, `data.js` and `app.js` (use the date and time, e.g. `?v=202612151530`).
Without it, phones keep a cached old `app.js` that does not match the new page and show "Something broke".

## 4. After deploying

- Open the live site on a phone and reload once.
- Walk one branch three levels deep, open a question with Q, and answer it.
- If you see "Something broke", the old files are still cached: check step 3, then purge the Hostinger cache (hPanel → Performance / Cache).
