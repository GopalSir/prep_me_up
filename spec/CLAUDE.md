# CLAUDE.md — Project Engineering & Design Guardrails

## 1. Zero-Hallucination Content Rule (Mandatory)
- **Never invent or synthesize GATE questions from LLM memory.**
- Every `check` object in `data.js` MUST originate from either:
  1. An official IIT GATE Master Question Paper + Post-Challenge Final Answer Key (2007–2026), cross-referenced with a canonical **GATE Overflow** question ID, OR
  2. A deterministic Python simulation script in `pipeline/` whose output is mathematically asserted.
- Run `python3 pipeline/ingest_pyq.py` before committing any new question nodes.

## 2. Anti-Slop UI/UX Design Rules (Utility Dark)
- **System:** Utility Dark (Linear / Raycast / Geist).
- **Palette:** Base `--base: #111113`, Surface `--surface: #1a1a1d`, Signal Accent `--accent: #ff6b3d`. Semantic hairlines (`--pass`, `--warn`, `--fail`) are restricted strictly to 1px borders and subtle soft tints on tested states. Never use purple/indigo gradients, `#000000` pure black, or heavy drop shadows.
- **Typography:** `Geist` (`-0.02em` heading tracking) paired with `Geist Mono` for badges, stats, keys, and timestamps (`tabular-nums` globally).
- **Kill card bloat:** Separate sections with `1px` hairlines (`rgba(255,255,255,0.10)`) and whitespace. Keep radii sharp (`4px`–`6px` for controls/nodes, `10px` max for outer modal shells).
- **Zero external runtime dependencies:** Keep the frontend 100% vanilla HTML/CSS/JS with zero build steps so anyone can deploy it to static cloud hosting or `public_html`.
