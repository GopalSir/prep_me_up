# 3-Day Rolling Window Recall Methodology

## Why a 3-Day Rolling Window?
According to Ebbinghaus forgetting dynamics, unreviewed technical concepts experience their steepest decay within **24 to 72 hours** of initial exposure. Heavy SRS algorithms (like full SM-2 with 50-card backlogs) overwhelm students and cause abandonment.

Instead, this app enforces a **lightweight, high-compliance 2-Question Daily Pulse** bounded to a **72-hour rolling window**:
- **Low friction:** Answering 2 objective GATE questions takes **30–45 seconds**.
- **Recency-anchored:** Draws exclusively from concepts the student actually explored in the **last 3 days** (with graceful fallback to the 6 most recently studied nodes if the student returns after a multi-day break).

## Priority Scoring Formula
For every concept node $n$ with a verified `check` and `studiedAt > 0` inside the rolling window:

$$S(n) = \min\left(\frac{\Delta t_{\text{review}}}{24},\ 3.0\right) + 4.0 \cdot \mathbb{I}[\text{status}(n) = \text{weak}] + 2.5 \cdot \mathbb{I}[\text{status}(n) = \text{untested}] - 2.0 \cdot \mathbb{I}[\text{status}(n) = \text{passed} \land \Delta t_{\text{review}} < 12\text{h}]$$

- Nodes missed during map exploration or previous pulses (`weak`) receive a `+4.0` boost so they resurface immediately the next day.
- Nodes passed within the last 12 hours receive a `-2.0` cooldown so the 2-question pulse always tests fresh or vulnerable recall targets.

## `localStorage` Schema (`gate_explorer_progress_v1`)
```json
{
  "nodes": {
    "round-robin": {
      "seen": true,
      "status": "passed",
      "studiedAt": 1797327240000,
      "lastReviewedAt": 1797327300000
    }
  }
}
```
All data stays 100% client-side in `localStorage`—zero login walls, instant startup, and full offline resilience once cached.
