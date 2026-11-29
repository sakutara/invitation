# Tasks — gallery-3d-slideshow

Test commands run from the worktree root. Scenario ids are in `specs/photo-gallery-slideshow/spec.md`.
Waves are computed from Depends and Files overlap (gallery.ts / gallery.css / gallery tests are serial).

MERGE RISK: parallel changes `fix-scroll-jank` (scroll-scene.ts, parallax.ts, scene section of `main.css`) and
`fix-build-target` (scripts/deploy.sh, `server.ts` dev build dir). This change touches `main.css` ONLY in task 1.11
(delete the old gallery grid rules at ~653-665, nothing else). Do not edit `main.css :root`, scroll-scene.ts,
parallax.ts, scripts/deploy.sh, server.ts. If 1.11 conflicts, TL rebases and re-deletes the same lines.

## 1. Build and markup foundation

- [x] 1.1 Builder copies every stylesheet
  - Scenarios: gallery.layout.render
  - Files: src/backend/static-builder.ts, tests/integration/static-builder-css.test.ts
  - Test: `npx vitest run tests/integration/static-builder-css.test.ts`
  - Depends: —
  - UI: —
  - Done when: built output has `assets/css/main.css` and `assets/css/gallery.css` (every `*.css` in `src/frontend/styles/`); the test fails before the change.

- [x] 1.2 Pure gallery maths
  - Scenarios: gallery.nav.swipe, gallery.autoplay.advance, gallery.autoplay.pause-interaction, gallery.autoplay.offscreen, gallery.layout.coverflow
  - Files: src/frontend/scripts/gallery.ts, tests/unit/gallery-math.test.ts
  - Test: `npx vitest run tests/unit/gallery-math.test.ts`
  - Depends: —
  - UI: —
  - Done when: exports `AUTOPLAY_MS=4000, RESUME_MS=8000, SWIPE_MIN_PX=40, TAP_MAX_PX=8, wrapIndex, slideOffset, slideVars, swipeIntent, autoplayAllowed` per design section 3; tests cover n=1,2,3,7 even/odd wrap and the full autoplayAllowed truth table. `initGallery` is a stub returning undefined.

- [ ] 1.3 Gallery markup partial
  - Scenarios: gallery.layout.render, gallery.layout.empty, gallery.layout.single, gallery.layout.nojs, gallery.a11y.roving, gallery.autoplay.no-toggle
  - Files: src/frontend/templates/gallery.partials.ts, tests/unit/gallery-markup.test.ts
  - Test: `npx vitest run tests/unit/gallery-markup.test.ts`
  - Depends: —
  - UI: W1, W1a, W2, icons
  - Done when: `gallerySlideshow(photos)` emits the design section 2 contract (roles, labels `Ảnh i / n`, `<a href>` = lg jpg, ratio on `.gallery__print`, controls `hidden`, status live region, lightbox `<dialog>`, inline SVG icons, 0 photos = `.gallery__empty`, 1 photo = carousel without autoplay hooks); no Pause/Play control; no `data-scroll-progress`.

- [ ] 1.4 Wire gallery into the index page and fix old tests
  - Scenarios: gallery.layout.render
  - Files: src/frontend/templates/index.template.ts, tests/unit/index-template.test.ts
  - Test: `npx vitest run tests/unit/index-template.test.ts tests/unit/gallery-markup.test.ts`
  - Depends: 1.3
  - UI: W1
  - Done when: lines 16-31 replaced by `gallerySlideshow(gallery)`; `documentShell` gets `head` with `<link rel="stylesheet" href="assets/css/gallery.css">`; the ratio assertions at index-template.test.ts:113-140 target `.gallery__print`; invitation page untouched.

## 2. Styles

- [ ] 2.1 gallery.css: tokens, coverflow layout, no-JS strip, empty state
  - Scenarios: gallery.layout.coverflow, gallery.layout.nojs, gallery.layout.single
  - Files: src/frontend/styles/gallery.css, tests/unit/gallery-css.test.ts
  - Test: `npx vitest run tests/unit/gallery-css.test.ts`
  - Depends: 1.3
  - UI: W1, W1a, motion tokens block
  - Done when: `:root` motion tokens (`--dur-gallery: 600ms` etc., reusing `--ease-out` from main.css); stage `perspective`, section `overflow: clip`; slide transform from `--o/--a/--z/--s`; `.no-js` scroll-snap strip; only `transform`/`opacity` transitioned; CSS test asserts the tokens and that no layout property appears in any `transition`.

- [ ] 2.2 gallery.css: controls, narrow-screen buttons, lightbox, motion rows, reduced motion
  - Scenarios: gallery.nav.narrow-buttons, gallery.a11y.targets, gallery.reduced, ui.gallery.motion.m1, ui.gallery.motion.m2, ui.gallery.motion.m3, ui.gallery.motion.m5-m6, ui.gallery.motion.m7
  - Files: src/frontend/styles/gallery.css, tests/unit/gallery-css-motion.test.ts
  - Test: `npx vitest run tests/unit/gallery-css.test.ts tests/unit/gallery-css-motion.test.ts`
  - Depends: 2.1
  - UI: W1, W2, M1, M1.1, M2, M2.1, M2.2, M2.3, M3, M4, M5, M6, M7
  - Done when: `.gallery__btn` 44x44 min, 3px `:focus-visible`, visually hidden (clip) below 761px and revealed on focus; lightbox + `::backdrop` + M5/M6/M7 via tokens; `data-wrap` opacity-only rule (M2.3); `@media (prefers-reduced-motion: reduce)` = flat, opacity only, <= 150ms (`--dur-fast`), no veil; `html.gallery-lock`.

- [ ] 2.3 Remove the old grid rules from main.css
  - Scenarios: gallery.layout.render
  - Files: src/frontend/styles/main.css
  - Test: `npx vitest run tests/unit/index-template.test.ts && npm run typecheck`
  - Depends: 1.4, 2.1
  - UI: —
  - Done when: `.gallery`, `.gallery__item*` and the two grid `@media` rules (~653-665) are deleted; `.gallery-wrap` and `.gallery__empty` kept; `git diff --stat` shows main.css deletions only in that block. MERGE RISK with fix-scroll-jank (see top).

## 3. Behaviour (gallery.ts, serial)

- [ ] 3.1 initGallery core: slide state, buttons, keys, roving focus, live region
  - Scenarios: gallery.nav.buttons, gallery.nav.keys, gallery.a11y.roving, gallery.a11y.live, gallery.layout.single, gallery.nav.narrow-buttons
  - Files: src/frontend/scripts/gallery.ts, src/frontend/scripts/index.ts, tests/unit/gallery-init.test.ts
  - Test: `npx vitest run tests/unit/gallery-init.test.ts tests/unit/gallery-math.test.ts`
  - Depends: 1.2, 1.3
  - UI: W1
  - Done when: jsdom test (markup from `gallerySlideshow`) shows `--o/--a/--z/data-shown/data-wrap` written only on change, `aria-hidden` and tabindex roving, prev/next + ArrowLeft/Right/Home/End, focus follows on keyboard moves, `visible` from matchMedia, controls un-hidden when count > 1, live text `Ảnh i / n: caption`; `initGallery` returns a cleanup and is called once from `scripts/index.ts`.

- [ ] 3.2 Pointer: swipe, tap neighbour, drag follow
  - Scenarios: gallery.nav.swipe, gallery.nav.tap-neighbour, ui.gallery.motion.m3
  - Files: src/frontend/scripts/gallery.ts, tests/unit/gallery-pointer.test.ts
  - Test: `npx vitest run tests/unit/gallery-pointer.test.ts tests/unit/gallery-init.test.ts`
  - Depends: 3.1
  - UI: M3
  - Done when: pointer events drive `swipeIntent`; tap on neighbour = goTo, tap on centre = open request hook for 3.4; click after swipe swallowed; `--drag` written in one rAF per frame (write only), cleared on release.

- [ ] 3.3 Autoplay with pauses
  - Scenarios: gallery.autoplay.advance, gallery.autoplay.pause-interaction, gallery.autoplay.offscreen, gallery.autoplay.no-toggle, gallery.reduced
  - Files: src/frontend/scripts/gallery.ts, tests/unit/gallery-autoplay.test.ts
  - Test: `npx vitest run tests/unit/gallery-autoplay.test.ts tests/unit/gallery-init.test.ts`
  - Depends: 3.2
  - UI: —
  - Done when: fake-timer test: advance every 4000 ms in view; stops on hover (mouse), focus-within, hidden tab, < 35 % in view, lightbox open, reduced motion (also on change); manual move resumes after 8000 ms idle; aria-live `off` while running, `polite` otherwise; no IntersectionObserver = no autoplay.

- [ ] 3.4 Lightbox behaviour
  - Scenarios: gallery.lightbox.open, gallery.lightbox.nav, gallery.lightbox.close, ui.gallery.motion.m5-m6, ui.gallery.motion.m7
  - Files: src/frontend/scripts/gallery.ts, tests/unit/gallery-lightbox.test.ts
  - Test: `npx vitest run tests/unit/gallery-lightbox.test.ts tests/unit/gallery-init.test.ts`
  - Depends: 3.3
  - UI: W2, M5, M6, M7
  - Done when: link click/Enter/centre tap `preventDefault` + `showModal()` (no showModal = link navigates); image filled from slide srcsets `sizes="100vw"`; prev/next/keys/swipe move the carousel index too; Esc intercepted to play the close motion then `close()`; focus returns to the current slide link; `html.gallery-lock` toggled; counter/caption updated.

## 4. End-to-end (single spec file, serial)

- [ ] 4.1 Update existing gallery e2e and add layout/nav/a11y scenarios
  - Scenarios: gallery.layout.render, gallery.layout.coverflow, gallery.layout.nojs, gallery.nav.buttons, gallery.nav.keys, gallery.nav.swipe, gallery.nav.tap-neighbour, gallery.nav.narrow-buttons, gallery.a11y.roving, gallery.a11y.live, gallery.a11y.targets
  - Files: tests/e2e/wedding-webapp.spec.ts
  - Test: `npm run test:e2e -- --grep gallery`
  - Depends: 2.2, 2.3, 3.2
  - UI: W1, W1a
  - Done when: line ~36 test targets the centre slide for lazy-image check; both viewports; `javaScriptEnabled: false` strip; no horizontal overflow at 390 and 1920; swipe on the mobile project, ◀ ▶ visible on desktop and hidden-but-focusable on mobile.

- [ ] 4.2 E2E autoplay, lightbox, reduced motion, motion rows
  - Scenarios: gallery.autoplay.advance, gallery.autoplay.pause-interaction, gallery.autoplay.offscreen, gallery.autoplay.no-toggle, gallery.lightbox.open, gallery.lightbox.nav, gallery.lightbox.close, gallery.reduced, ui.gallery.motion.m1, ui.gallery.motion.m2, ui.gallery.motion.m3, ui.gallery.motion.m5-m6, ui.gallery.motion.m7
  - Files: tests/e2e/wedding-webapp.spec.ts
  - Test: `npm run test:e2e -- --grep gallery`
  - Depends: 4.1, 3.4
  - UI: W1, W2, M1-M7
  - Done when: `page.clock` autoplay + pause on hover/focus/offscreen; lightbox open/nav/Esc/focus return; `emulateMedia` reduced motion (no 3D, no autoplay, opacity <= 150 ms); computed `transition-property` has no layout property; main check green (the 4 known stale e2e failures may remain, not new ones).

## Waves

1. 1.1, 1.2, 1.3 (parallel, no overlap)
2. 1.4, 2.1, 3.1 (1.4 and 3.1 need 1.3 / 1.2; no file overlap)
3. 2.2, 2.3, 3.2
4. 3.3
5. 3.4, 4.1 (4.1 needs 3.2 only, so it can start in wave 4 if RAM allows)
6. 4.2
