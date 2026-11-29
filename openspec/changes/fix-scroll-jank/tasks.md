# Tasks: fix-scroll-jank (TDD: RED test first, then GREEN)

- [x] 1.1 Fix the 4 stale e2e tests
  - Scenarios: — (existing behaviour)
  - Files: tests/e2e/wedding-webapp.spec.ts
  - Test: `npm run test:e2e`
  - Depends: —
  - UI: —
  - Done when: 30/30 e2e pass. Line 44 `data-cta="rsvp"` -> `rsvp-bottom`; the parallax test uses an element that exists (`.story-section__bg`, speed 0.25); the other 2 failures are found by running e2e and fixed to match current markup (no source edits; if a failure is a real bug, stop and report).

- [ ] 2.1 Remove time smoothing (JS path)
  - Scenarios: scroll.lag.zero, scroll.reduced
  - Files: src/frontend/scripts/scroll-scene.ts, tests/unit/scroll-scene.test.ts
  - Test: `npx vitest run tests/unit/scroll-scene.test.ts tests/unit/envelope-invite.test.ts`
  - Depends: —
  - UI: —
  - Done when: `follow`, `shown`, dt/`last` and the "keep rAF while moving" loop are gone; one rAF per scroll event writes progress = f(scrollY). RED test (jsdom, stubbed rects): after a scroll + one frame `--scene`/`--sp` equal the pure functions; a second frame writes nothing; reduced motion gives 1.

- [ ] 2.2 Cache geometry, compute from scrollY, reads before writes
  - Scenarios: scroll.noforcedlayout
  - Files: src/frontend/scripts/scroll-scene.ts, tests/unit/scroll-scene.test.ts
  - Test: `npx vitest run tests/unit/scroll-scene.test.ts`
  - Depends: 2.1
  - UI: —
  - Done when: page-top/height of each scene and tracked element measured in `measure()` on init, `resize`, `load`, ResizeObserver on `document.body`; the scroll frame uses `scrollY` only. RED test: spy `getBoundingClientRect` = 0 calls during a scroll frame (measure only on init/resize). `scrollSceneTo` unchanged behaviour.

- [ ] 2.3 Write variables on the moving elements, not the scene root
  - Scenarios: scroll.noforcedlayout
  - Files: src/frontend/scripts/scroll-scene.ts, src/frontend/styles/main.css, tests/unit/scroll-scene.test.ts, tests/unit/envelope-invite.test.ts
  - Test: `npx vitest run tests/unit/scroll-scene.test.ts tests/unit/envelope-invite.test.ts`
  - Depends: 2.2
  - UI: existing envelope rows only (no visual change)
  - Done when: each phase variable (`--cover --stage --flap --rise --fan --read`) is set only on the elements whose CSS consumes it (list from main.css lines ~339-519 and `.vinyl`/`.scene__*`), not on `[data-scroll-scene]`; `is-open`/`is-done` classes unchanged. Test asserts the scene root has no phase inline vars and each consumer has its own. Screenshots at 390x844 and 1920x1080 identical in the final state (e2e task 3.1).

- [ ] 2.4 CSS scroll-driven path for `--sp` entrances (`.rise` etc., opacity/transform only)
  - Scenarios: scroll.lag.zero, scroll.reduced
  - Files: src/frontend/styles/main.css, src/frontend/scripts/scroll-scene.ts, tests/unit/scroll-scene.test.ts
  - Test: `npx vitest run tests/unit/scroll-scene.test.ts`
  - Depends: 2.3
  - UI: —
  - Done when: under `@supports (animation-timeline: view())` and not reduced motion, entrances use `animation-timeline: view()` + `animation-range` from `data-scroll-span`; JS skips `--sp` writes when `CSS.supports('animation-timeline','view()')`; fallback unchanged. Unit test covers the support switch (stub `CSS.supports`). Open question 1 below applies to the scene itself.

- [ ] 3.1 Regression e2e: lag 0 and no forced layout
  - Scenarios: scroll.lag.zero, scroll.noforcedlayout, scroll.reduced
  - Files: tests/e2e/wedding-webapp.spec.ts
  - Test: `npm run test:e2e`
  - Depends: 2.3, 2.4
  - UI: —
  - Done when: (a) wrap `Element.prototype.getBoundingClientRect` via `addInitScript`, scroll through the scene in steps, assert 0 calls from scroll frames; (b) after `scrollTo` + 1 rAF, computed `--scene` equals `sceneProgress` of `scrollY` and does not change over the next 400 ms; (c) reduced-motion run pins to 1; (d) no horizontal overflow at both viewports. Test names contain the scenario ids.

- [ ] 3.2 Perf check and main check
  - Scenarios: —
  - Files: .orchestra/runs/fix-scroll-jank/after.md
  - Test: `node .orchestra/runs/fix-scroll-jank/tools/measure.cjs` (as in diagnosis.md), then `npm run typecheck && npm test && openspec validate --all --strict && npm run test:e2e`
  - Depends: 3.1
  - UI: —
  - Done when: lag gap ~0 px, forced style+layout in rAF down from ~850 ms (mobile index) per the diagnosis table; numbers recorded. iOS Safari real-device check left to the owner.

## Open questions
1. The scene (6 overlapping phases, easeSine, calc chains over ~15 elements) cannot be a pure CSS `animation-timeline` without rewriting the envelope CSS as per-element keyframes. Plan: tasks 2.1-2.3 give lag 0 and no forced recalc in JS for the scene, CSS timeline only for `--sp` (2.4). Confirm, or ask SA for an EA to move the scene to CSS keyframes.
2. Two of the 4 stale e2e failures are not named by the owner; task 1.1 identifies them.
