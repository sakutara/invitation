---
type: reference
title: Motion tokens
description: Durations, easings and behaviour constants for public-site motion; devs use only these names.
okf_version: "0.2"
generated: { by: claude-opus-5-5, at: 2026-11-29T00:00:00Z }
---

# Motion tokens

Status: draft (decision [0001](/knowledge/decisions/0001-motion-tokens.md), owner verification pending).
Declared in the `:root` block at the top of `src/frontend/styles/gallery.css` (first user: `gallery-3d-slideshow`);
`--ease-out` already lives in `src/frontend/styles/main.css:40`.

| token | value | use |
|---|---|---|
| `--dur-instant` | 100ms | press |
| `--dur-fast` | 150ms | small element in/out; the reduced-motion ceiling |
| `--dur-base` | 200ms | exits, caption/image swaps, drag snap-back |
| `--dur-slow` | 300ms | enters, lightbox open — the ceiling for UI motion |
| `--dur-gallery` | 600ms | coverflow photo move only (owner exception 2026-11-29, decision 0001) |
| `--ease-out` | cubic-bezier(0.22, 1, 0.36, 1) | enter (project value, predates the house default `0.2, 0, 0, 1`) |
| `--ease-in` | cubic-bezier(0.4, 0, 1, 1) | exit |
| `--ease-in-out` | cubic-bezier(0.4, 0, 0.2, 1) | move on screen |
| `--stagger` | 40ms | per item, max 6 items |

Rules: animate `transform`/`opacity` only (colours/borders allowed for hover/focus ≤ `--dur-fast`); exit faster than
enter; interruptible (retarget, no queues); every motion has a reduced-motion form (opacity only, ≤ `--dur-fast`).
Scroll-linked motion (`--sp`, scene phases, parallax) is outside this table: see `okf/design_tokens.md` "Parallax Transition Policy".
It tracks `scrollY` directly (no easing, zero lag), reads layout only on load/resize, and writes phase variables only on
their consumers (`--scene`/`--stage` on the `.scene` stage) — `openspec/specs/wedding-frontend-pages/spec.md`. The gallery
does not use `--sp`.
Older rules in `main.css` (0.25s/0.7s/0.9s) predate these tokens and are not migrated yet.

## Behaviour constants (JS, `src/frontend/scripts/gallery.ts`)
| name | value | meaning |
|---|---|---|
| `AUTOPLAY_MS` | 4000 | slideshow advance interval |
| `RESUME_MS` | 8000 | idle time after a manual move before autoplay resumes |
| `SWIPE_MIN_PX` | 40 | horizontal travel that commits a swipe |
| `TAP_MAX_PX` | 8 | below this a pointer release is a tap |
| `DRAG_FACTOR` | 0.35 | drag follow ratio (M3) |
| `ENTER_THRESHOLD` | 0.35 | share in view that counts as in view (autoplay) and starts the entrance (M1) |
| `ENTER_MS` | 500 | entrance stagger window (`data-entering`) |

Known deviation: a drag released inside the entrance window snaps back over 0.3s instead of `--dur-base` (debt, see
`knowledge/architecture/as-is.md`). Shipped in `gallery-3d-slideshow` (archived 2026-11-29); not yet checked in iOS Safari.
