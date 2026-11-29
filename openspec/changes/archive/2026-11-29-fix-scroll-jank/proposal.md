# fix-scroll-jank

## Why
Measured diagnosis (`.orchestra/runs/fix-scroll-jank/diagnosis.md`): the envelope scene trails scroll by ~100 ms (time-based `follow()`, 70 ms half-life) and every frame forces a style recalc of ~100 elements (`getBoundingClientRect` right after the scene-root variable write), about 50% of main-thread time.

## What changes (owner-confirmed 2026-11-29, only these)
1. Remove time smoothing in `scroll-scene.ts`: progress = f(scrollY) synchronously. CSS scroll-driven animations (`animation-timeline`) on transform/opacity where supported, JS path as fallback (Safari/Firefox).
2. No forced recalc: offsets cached on resize/load, progress computed from `scrollY`, reads before writes, CSS variables written on the moving elements instead of the scene root.
3. Fix the 4 stale e2e tests; add regression checks (lag 0, no `getBoundingClientRect` in the scroll frame).

## Out of scope (owner declined)
Animated `filter`/`box-shadow`, merging the 3 scroll loops, deleting `reveal.ts`. The gallery is untouched (gallery-3d-slideshow). `deploy.sh`/`server.ts` untouched (fix-build-target).

## Impact
`src/frontend/scripts/scroll-scene.ts`, `src/frontend/styles/main.css` (envelope/`.rise` consumers), `tests/unit/`, `tests/e2e/wedding-webapp.spec.ts`. Reduced motion unchanged (progress pinned to 1).
