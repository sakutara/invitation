# Proposal

## Why

Owner request (2026-11-29): "Thay đổi cách hiển thị gallery ảnh, chuyển từ trạng thái tile sang trạng thái slideshow 3D".
The album on the announcement page (`index.html`, `#gallery`) is a 3-column grid of tilted prints
(`src/frontend/templates/index.template.ts:13-31`, `src/frontend/styles/main.css:652-665`). With many
photos it becomes a long scroll of small prints; guests should instead see one photo at a time, large,
with the rest of the album visible in depth, and be able to open any photo full screen.

## What Changes

- Replace the tile grid with a **coverflow slideshow**: the current photo large in the centre, its
  neighbours tilted back into depth on each side. No dot indicators.
- **Autoplay** every ~4 s; it pauses while the guest interacts (hover, focus, swipe, buttons, keys)
  and resumes after 8 s idle; it never runs off screen, in a hidden tab, while the lightbox is open or under
  reduced motion. No Pause/Play button (owner decision 2026-11-29, see design.md).
- Navigation: swipe on touch screens, tap a neighbour to bring it to the centre, ◀ ▶ buttons (visible on wide
  screens; on narrow screens visually hidden but focusable, shown on focus), and Arrow/Home/End keys.
- Tap / Enter on the centre photo opens a **full-screen lightbox** (prev/next, swipe, arrow keys,
  Esc or ✕ closes, focus returns to the photo).
- Accessibility: one tab stop for the photos (roving focus), a polite live region naming the current
  photo, carousel/slide roles, 44 px targets, visible focus.
- `prefers-reduced-motion: reduce`: no autoplay, no 3D; photos change with a short flat cross-fade.
- Without JavaScript the album stays usable as a horizontal scroll-snap strip with links to each photo.
- The gallery no longer uses the scroll-driven `--sp` entrance (one-shot IntersectionObserver instead),
  which also removes up to N tracked elements from `scroll-scene.ts`.

## Capabilities

### New Capabilities
- `photo-gallery-slideshow`: coverflow album with autoplay, swipe/keys/buttons, lightbox, a11y and reduced motion.

### Modified Capabilities
- none (the `wedding-frontend-pages` requirement "a dynamic photo gallery adapting to the number of
  backend photos" still holds).

## Wireframes

### W1 Album — coverflow (AC1–AC5)
```
┌──────────────────────────────┐
│   Chuyện của chúng mình       │
│  ┌─┐  ┌────────────┐  ┌─┐     │  neighbours tilted back (AC1)
│  │ │  │            │  │ │     │  tap centre -> W2 (AC4)
│  │ │  │   ảnh 3    │  │ │     │  tap neighbour -> it comes to centre
│  └─┘  │            │  └─┘     │  swipe left/right (AC3)
│       └────────────┘          │
│        Lễ ăn hỏi              │  caption of the centre photo
│                               │  ◀ ▶ only on wide screens (AC3)
└──────────────────────────────┘
```
States: W1a no photos ("Album ảnh cưới sẽ sớm được cập nhật.") · W1b one photo (no controls, no autoplay) ·
W1c reduced motion (flat, cross-fade, no autoplay) · W1d no JS (horizontal strip).
Motion intent:
- M1 When the album scrolls into view it should feel like prints being dealt out from a stack. (AC1)
- M2 Changing photo must read as a slow, deliberate album turn (about 0.6 s, owner 2026-11-29), so guests keep their place. (AC2, AC3)
- M3 A swipe should follow the finger a little so the gesture feels answered. (AC3)

### W2 Lightbox (AC4)
```
┌──────────────────────────────┐
│                          [✕] │  Esc / ✕ closes, back to W1
│                              │
│   ◀      ┌──────────┐     ▶  │
│          │  ảnh 3   │        │  swipe / arrow keys = prev/next
│          └──────────┘        │
│      Lễ ăn hỏi · 3 / 7       │
└──────────────────────────────┘
```
Motion intent:
- M5 The photo should grow out of the page so the guest knows where it came from; closing returns calmly. (AC4)

## Acceptance criteria
- AC1 Coverflow layout with centre photo and tilted neighbours, any number of photos, no dots, no page horizontal overflow.
- AC2 Autoplay ~4 s, paused on interaction (resumes after 8 s idle), never off screen, in a hidden tab, in the lightbox or under reduced motion.
- AC3 Swipe (touch), tap-neighbour, ◀ ▶ buttons and Arrow/Home/End keys.
- AC4 Full-screen lightbox from the centre photo; Esc closes; focus returns.
- AC5 Roving focus, live region, reduced motion = no autoplay + flat cross-fade.

## Impact

- New: `src/frontend/templates/gallery.partials.ts`, `src/frontend/scripts/gallery.ts`, `src/frontend/styles/gallery.css`.
- Small edits: `index.template.ts` (call the partial, add the stylesheet link), `scripts/index.ts` (one init call),
  `static-builder.ts` (copy every `styles/*.css`), `main.css` (delete the old grid rules in the story section only).
- Tests: `tests/unit/gallery.test.ts` (new), `tests/unit/index-template.test.ts`, `tests/e2e/wedding-webapp.spec.ts`.
- No new runtime dependencies. No data/DB change.
- Runs in parallel with `fix-scroll-jank` (owns `scroll-scene.ts`, `parallax.ts`, main.css scene section).
