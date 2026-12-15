# Anti-Slop UI Design System (Utility Dark)

## 1. Visual Tokens
| Token | Value | Role |
| :--- | :--- | :--- |
| `--base` | `#111113` | Primary canvas background with subtle `24px` dot matrix |
| `--surface` | `#1a1a1d` | Node cards, inspector sidebar, mobile bottom sheet |
| `--surface-2` | `#222226` | Active segmented control pill |
| `--accent` | `#ff6b3d` | Signal orange: active focus border, active edge path, primary CTA |
| `--pass` | `#34d399` | Restrained emerald hairline for verified passed nodes |
| `--warn` | `#fbbf24` | Restrained amber hairline for weak nodes queued for recall |
| `--fail` | `#f87171` | Restrained coral hairline for incorrect option feedback |

## 2. Anti-Slop Enforcement Checklist
- **No card bloat:** Sections are separated by `1px solid rgba(255,255,255,0.10)` hairlines rather than nested drop-shadow boxes.
- **Strict radii:** `3px`–`4px` for badges/buttons, `6px` for graph nodes, `10px` max for the recall modal shell.
- **Typography discipline:** `Geist` (`-0.02em` tracking) for concept titles; `Geist Mono` with `tabular-nums` for exam provenance tags, counts, keyboard hints, and progress metrics.
