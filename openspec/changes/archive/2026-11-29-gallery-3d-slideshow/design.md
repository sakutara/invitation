# Design

## Context

- Gallery today: SSR grid in `index.template.ts:13-31` (figures `.gallery__item`, inline `aspect-ratio`,
  tilt `--r`, `data-scroll-progress`), placed by `storySection()` (`envelope.partials.ts:321-334`) as
  `#gallery.gallery-wrap`; CSS `main.css:652-665`; no JS of its own, entrance from `--sp` (`scroll-scene.ts`).
- Photos: `placement = 'gallery'` ordered by `sort_order`; `picture()` (`partials.ts:65`) emits
  webp/jpg srcsets (sm/md/lg/fhd) and `loading="lazy"`.
- Builder copies only `styles/main.css` (`static-builder.ts:125-126`); scripts bundled per page entry by esbuild
  (`SCRIPT_ENTRIES`, target safari15/ios15/chrome90).
- Parallel change `fix-scroll-jank` edits `scroll-scene.ts`, `parallax.ts` and the main.css scene section.

## Goals / Non-Goals

Goals: coverflow slideshow (AC1), autoplay with pauses (AC2), swipe/tap/buttons/keys (AC3), lightbox (AC4),
a11y + reduced motion (AC5); only `transform`/`opacity` animated; no per-frame layout reads; no new deps.

Non-goals: dot indicators, thumbnails strip, zoom/pinch inside the lightbox, deep links to a photo,
changes to the CMS, photo data or the invitation page.

## Decisions

### 1. Module boundaries (TL splits tasks on these lines)

| part | file | owner of |
|---|---|---|
| Markup | `src/frontend/templates/gallery.partials.ts` (new) | `gallerySlideshow(photos: PhotoRecord[]): string` -> carousel + lightbox `<dialog>` + inline SVG icons; empty state |
| Page wiring | `src/frontend/templates/index.template.ts` | replace lines 16-31 with `const galleryHtml = gallerySlideshow(gallery)`; pass `head: '<link rel="stylesheet" href="assets/css/gallery.css">'` to `documentShell` |
| Behaviour | `src/frontend/scripts/gallery.ts` (new) | pure maths + `initGallery()`; imported once from `scripts/index.ts` |
| Styles | `src/frontend/styles/gallery.css` (new) | all `.gallery*` rules incl. no-JS, reduced motion, lightbox; motion tokens `:root` block (see ui.md) |
| Builder | `src/backend/static-builder.ts:125-126` | copy every `*.css` in `src/frontend/styles/` to `assets/css/` (was: main.css only) |
| Old CSS | `src/frontend/styles/main.css:653-665` | delete `.gallery`, `.gallery__item*`, the two `@media` grid rules. Keep `.gallery-wrap`, `.gallery__empty`. Nothing else in main.css changes |

`storySection()` is unchanged (it already receives `galleryHtml`). `scroll-scene.ts`, `parallax.ts` are not touched.

### 2. Markup contract (SSR, progressive enhancement)

```html
<section class="gallery" aria-roledescription="carousel" aria-label="Album ảnh cưới" data-gallery data-count="7">
  <div class="gallery__stage">                                     <!-- perspective; pointer/swipe target -->
    <figure class="gallery__item[ gallery__item--portrait]" role="group" aria-roledescription="slide"
            aria-label="Ảnh 3 / 7" data-index="2">
      <a class="gallery__open" href="{lg jpg}" aria-label="Xem ảnh lớn: {caption}" tabindex="-1|0">
        <span class="gallery__print" style="aspect-ratio: 640 / 427; --ar: 1.4988">{picture() sizes="(max-width: 760px) 72vw, 30vw"}</span>
      </a>
      <figcaption>{caption}</figcaption>                         <!-- only if caption -->
    </figure> …
  </div>
  <div class="gallery__controls" hidden>                          <!-- JS removes hidden when count > 1; narrow: visually hidden until focus -->
    <button type="button" class="gallery__btn" data-gallery-prev aria-label="Ảnh trước">{chevron-left}</button>
    <button type="button" class="gallery__btn" data-gallery-next aria-label="Ảnh tiếp theo">{chevron-right}</button>
  </div>
  <p class="gallery__status visually-hidden" aria-live="off" aria-atomic="true"></p>
  <dialog class="gallery__lightbox" aria-label="Xem ảnh lớn">…close, prev, next, <figure> with <img>, caption, counter…</dialog>
</section>
```
- The `<a href>` points at the `lg` jpg: no-JS and browsers without `HTMLDialogElement.showModal` open the
  image file; JS calls `preventDefault()` and opens the dialog instead.
- Keeps `.gallery__item` / `--portrait` so existing selectors survive; the stored ratio moves to `.gallery__print`
  (no crop; the print fits inside the slide box, see ui.md).
- No `data-scroll-progress` on gallery elements any more (entrance via IntersectionObserver, ui.md M1).
- 0 photos: existing `.gallery__empty` paragraph, no carousel. 1 photo: carousel markup, controls stay hidden, no autoplay.

### 3. Behaviour contract (`gallery.ts`)

```ts
export const AUTOPLAY_MS = 4000;        // advance interval
export const RESUME_MS = 8000;          // idle time after a manual move before autoplay resumes
export const SWIPE_MIN_PX = 40;         // commit threshold
export const TAP_MAX_PX = 8;            // below this a pointerup is a tap
export function wrapIndex(i: number, n: number): number;                    // ((i % n) + n) % n
export function slideOffset(i: number, current: number, n: number): number; // signed shortest distance, |o| <= floor(n/2); n=2 -> {0, 1}
export function slideVars(offset: number, visible: number): { o: number; a: number; z: number; shown: boolean }; // a = |o|, z = 10 - a, shown = a <= visible
export function swipeIntent(dx: number, dy: number): -1 | 0 | 1;            // 0 unless |dx| >= SWIPE_MIN_PX && |dx| > 1.2 * |dy|; dx<0 -> +1 (next)
export function autoplayAllowed(s: { reduced: boolean; hovered: boolean; focusWithin: boolean;
  inView: boolean; docHidden: boolean; lightboxOpen: boolean; idleSince: number; now: number; count: number }): boolean;
export function initGallery(root?: ParentNode, win?: Window): (() => void) | undefined; // returns cleanup; undefined if no [data-gallery]
```
- `goTo(index, source)` writes `--o`, `--a`, `--z` and `data-shown` on each slide **only on change** (n writes,
  no reads); CSS transitions do the motion. A slide whose offset jumps by more than 1 (wrap) gets
  `data-wrap` for that change: CSS transitions only its opacity, so it never flies across the stage.
- `visible` = 1 below 761 px, 2 above, from `matchMedia('(min-width: 761px)')` change events (no measuring).
- Roving focus: only the current slide's `.gallery__open` has `tabindex="0"`; on keyboard-driven moves focus
  follows to the new current link. Keys on the section: ArrowLeft/Right = prev/next, Home/End = first/last.
  Non-current slides get `aria-hidden="true"`; their links `tabindex="-1"`.
- Pointer: `pointerdown/move/up` on `.gallery__stage` with `touch-action: pan-y` (vertical page scroll stays
  native). Drag follow writes `--drag` on the stage inside one rAF per frame (write only). `pointerup` ->
  `swipeIntent`; a tap (< `TAP_MAX_PX`) on a neighbour = `goTo(that)`, on the centre = open lightbox; the
  click after a swipe is swallowed.
- Autoplay: `setTimeout` chain re-armed after every move; evaluated by `autoplayAllowed`. Inputs: IO on the
  section (`threshold: 0.35`), `visibilitychange`, `pointerenter/leave` (mouse only), `focusin/focusout`,
  manual move -> `idleSince = now` (resumes after `RESUME_MS`; there is no permanent stop), lightbox open ->
  never, reduced motion -> never. Live region: `aria-live="off"` while autoplay
  runs, `"polite"` otherwise; text `Ảnh 3 / 7: {caption}`.
- Lightbox: `dialog.showModal()`; fills its `<img>` from the slide's `<source>`/`<img>` srcsets with
  `sizes="100vw"`; prev/next/keys/swipe change the carousel index too (the carousel is in sync on close).
  `cancel` (Esc) is intercepted to play the close motion, then `close()`; focus returns to the current slide
  link. `html.gallery-lock { overflow: hidden }` while open. Autoplay is off while open.
- Reduced motion: `matchMedia('(prefers-reduced-motion: reduce)')` read at init and on change.

### 4. Owner decision: no Pause/Play control (2026-11-29)

The owner declined a Pause/Play button. This knowingly deviates from WCAG 2.2.2 (Pause, Stop, Hide) for content
that auto-advances beyond 5 s. Mitigations: autoplay stops on hover, focus inside the carousel and any manual move
(resumes after `RESUME_MS` idle), never runs off screen (< 35 % in view) or in a hidden tab, is off while the lightbox
is open, and is disabled under `prefers-reduced-motion: reduce`. Keyboard/AT users stop it by focusing the carousel.

### 5. Motion tokens

First project motion tokens (`knowledge/ui/motion.md`, decision `knowledge/decisions/0001-motion-tokens.md`, draft; owner verifies at gate plan).
`--dur-gallery: 600ms` is the coverflow move (owner-requested, above the 300 ms house ceiling).
Declared in a `:root` block at the top of `gallery.css` for now (keeps `main.css :root` untouched during
`fix-scroll-jank`); a later change may move them into `main.css`. The existing `--ease-out` in `main.css:40`
is reused, not redefined.

## Data model / migration

None. Same `photos` rows, same image variants.

## Failure / degraded behaviour

- No JS: `.no-js` CSS shows a horizontal scroll-snap strip of prints (overflow contained in the section); links open the image.
- No `showModal`: link navigates to the image (no lightbox). No `IntersectionObserver`: no autoplay (never
  advances unseen); entrance shown in its end state.
- Image fails to load: the print keeps its ratio (white frame), carousel still works.

## Risks / Trade-offs

- Coverflow moves at `--dur-gallery` (600 ms, owner 2026-11-29), above the house 300 ms ceiling; recorded in
  decision 0001. During the longer move input stays live and retargets (no queue); reduced motion stays ≤ 150 ms.
- ◀ ▶ below 761 px: visually hidden (clip pattern) but in the DOM and focusable; on `:focus-visible` they appear
  over the stage edges. VoiceOver/TalkBack users cannot swipe, and WCAG 2.5.7 needs a single-pointer alternative
  (tap-neighbour covers sighted touch users).
  use the swipe and WCAG 2.5.7 needs a single-pointer alternative (tap-neighbour covers sighted touch users).
- `z-index` swaps at the start of a move (not animatable): a neighbour passes in front a frame early; acceptable.
- Safari: `perspective` on the stage with `overflow: clip` on the section (not on the stage) to avoid flattening.
- Many photos (20+): all slides are in the DOM; non-shown slides are `opacity: 0` with no `will-change`, so only
  2*visible+1 layers are promoted. Lazy images in the shown range load first; others load when the browser decides.
- Merge with `fix-scroll-jank`: both touch `main.css` but different sections (story vs scene); the gallery's
  removal of `data-scroll-progress` lowers the tracked-element count that change may assert on.
- Existing tests that will change: `tests/unit/index-template.test.ts:113-140` (ratio now on `.gallery__print`),
  e2e `wedding-webapp.spec.ts:36` (count still 7, but lazy-image check must target the centre slide).

## Test strategy

- Unit (`tests/unit/gallery.test.ts`, vitest): `wrapIndex`, `slideOffset` (n = 1, 2, 3, 7, even/odd wrap),
  `slideVars`, `swipeIntent`, `autoplayAllowed` truth table; jsdom `initGallery`: roving tabindex, aria-hidden,
  live text and aria-live switching, keys, fake timers for autoplay and `RESUME_MS`.
- Unit (`index-template.test.ts`): markup contract (roles, labels, counts 0/1/N, ratio on print, href = lg jpg, no `data-scroll-progress`).
- E2E (both viewports, one per spec scenario that needs a browser): buttons/keys move + focus, swipe via
  `page.mouse`/touch on mobile project, tap neighbour, lightbox open/Esc/focus return, autoplay advance
  and pause on hover/focus/offscreen (clock API `page.clock`), reduced motion (`emulateMedia`), no horizontal
  overflow, motion rows via computed `transition-*` (no layout properties transitioned), `javaScriptEnabled: false` strip.
