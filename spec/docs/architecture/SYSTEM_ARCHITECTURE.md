# System Architecture

## 1. Architectural Overview
The application is a zero-dependency client-side state machine composed of four decoupled layers:
1. **Static Knowledge Graph (`data.js`):** Nested tree of concept nodes (`id`, `tag`, `term`, `note`, `check`, `a[]`).
2. **Persistence & Rolling Recall Engine (`app.js` -> `progress`, `getRollingRecallPool()`):** Synchronizes node exposure timestamps and quiz outcomes with `localStorage`.
3. **Tidy Top-Down Tree Layout & Spring Physics (`layout()`, `tick()`):** Computes subtree widths dynamically and animates node `(x, y)` coordinates and camera pan/zoom using critically damped harmonic oscillators ($d = 2\sqrt{k}$).
4. **Adaptive Multi-Device Chrome (`index.html` + `style.css`):**
   - **Desktop (`>= 1024px`, fine pointer):** Persistent 316px right-hand Inspector housing Mode Switcher, 3-Day Rolling Recall trigger, live Verified Check card, Mastery stats, and Path breadcrumbs.
   - **Mobile / Tablet (`< 1024px` or coarse pointer):** Full-bleed touch canvas with top Recall/Fit/Mode header, bottom thumb-zone navigation dock (`Prev`, `Up`, `Expand`, `Next`), and dismissible bottom quiz sheet.

## 2. Dual-Mode Execution State Machine
- **`explore` (Default):** Clicking/tapping a parent node expands its immediate children so the student sees the full structural picture. Focusing any node with a `check` renders its verified objective question immediately.
- **`live` (`?mode=live`):** Clicking/tapping a parent node spawns dashed blank slots for children; pressing `Enter` / `Tap` triggers a staggered 3D card-flip reveal (`revealIn`), ideal for 1-on-1 live tutoring.
