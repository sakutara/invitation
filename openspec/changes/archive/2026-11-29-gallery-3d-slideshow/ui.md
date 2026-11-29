# UI — gallery-3d-slideshow

BR wireframes: `proposal.md` -> `## Wireframes`. Rules: `~/.claude/skills/orchestra/references/wireframes-motion.md`.
Style/palette/type: `knowledge/ui/style.md` · motion tokens: `knowledge/ui/motion.md`.
All CSS in `src/frontend/styles/gallery.css`; markup in `src/frontend/templates/gallery.partials.ts`.

## Screens

### W1 Album — coverflow (AC1, AC2, AC3, AC5)
Components: `gallerySlideshow()` (new) -> `.gallery` (section) · `.gallery__stage` · `.gallery__item` (slide) ·
`.gallery__open` (link) · `.gallery__print` (white frame) · `figcaption` · `.gallery__controls` · `.gallery__btn` x2 ·
`.gallery__status` (visually hidden live region). Sits in existing `#gallery.container.gallery-wrap`.

Narrow (375; rules apply up to 760 px):
```
 ┌──────────── container (100% - 2*space-md) ────────────┐
 │                                                        │
 │ ▐▌  ┌──────────────────────┐  ▐▌                       │  ±1 visible, peeking at the edges
 │ ▐▌  │                      │  ▐▌   rotateY ±42deg      │  ±2 and beyond: opacity 0
 │ ▐▌  │      photo 3         │  ▐▌   translateZ -160px   │
 │ ▐▌  │   (print, own ratio) │  ▐▌   veil .22            │
 │     │                      │                           │
 │     └──────────────────────┘                           │
 │           Lễ ăn hỏi  (centre caption only)             │
 │                                                        │
 │   ◀ ▶ visually hidden; on focus 48px over stage edges  │
 └────────────────────────────────────────────────────────┘
 slide box  --g-w: min(70vw, 300px) x --g-h: calc(--g-w * 1.25)
 step       --g-step: calc(--g-w * 0.62)   perspective 900px
```
Wide (1280; from 761 px):
```
 ┌──────────────────────── container (max 1180px) ────────────────────────┐
 │                                                                        │
 │  ▗▌   ▐█▌   ┌───────────────────────────┐   ▐█▌   ▐▖                   │  ±2 visible
 │  ▐▌   ▐█▌   │                           │   ▐█▌   ▐▌                   │  ±1: tilt 38deg, z -240px, veil .22
 │  ▐▌   ▐█▌   │          photo 3          │   ▐█▌   ▐▌                   │  ±2: tilt 38deg, z -480px, veil .44, opacity .7
 │  ▝▌   ▐█▌   │                           │   ▐█▌   ▐▘                   │
 │             └───────────────────────────┘                              │
 │                        Lễ ăn hỏi                                        │
 │                       (◀)        (▶)        44px, gap 16px              │
 └────────────────────────────────────────────────────────────────────────┘
 slide box  --g-w: clamp(280px, 24vw, 440px) x --g-h: calc(--g-w * 1.25)
 step       --g-step: calc(--g-w * 0.68)   perspective 1400px
```
Geometry (CSS on `.gallery__item`, JS writes integers `--o` signed offset, `--a` = |o|, `--s` = sign, `--z`):
```css
transform: translate3d(calc(var(--o) * var(--g-step) + var(--drag, 0px)), 0, calc(var(--a) * var(--g-depth) * -1))
           rotateY(calc(var(--s) * var(--g-tilt) * -1));
opacity: calc(1 - max(0, var(--a) - 1) * 0.3);   /* [data-shown="false"] -> 0, pointer-events: none */
z-index: var(--z);
```
- Slides are absolutely centred in the stage (`inset: 0; margin: auto; width: var(--g-w); height: var(--g-h)`),
  display grid, `place-items: center`. `.gallery__print`: `aspect-ratio` inline, `width: min(100%, calc(var(--g-h) * var(--ar)))`,
  white frame = existing print look (`box-shadow: 0 0 0 clamp(6px, .8vw, 11px) var(--color-white), 0 0 0 calc(... + 1px) rgba(43,74,107,.18), 0 26px 36px -18px rgba(9,19,38,.5)`), static (never transitioned).
- Veil: `.gallery__print::after` navy-deep `rgba(9, 19, 38, 1)`, `opacity: min(calc(var(--a) * 0.22), 0.44)`.
- Stage height `calc(var(--g-h) + 2.6em)` (room for caption); `.gallery { overflow-x: clip }` (no page overflow; not on the stage, keeps 3D).
- `will-change: transform, opacity` only on `[data-shown="true"]`.
- Caption: centre slide only (`opacity: 0` when `--a` > 0), italic 500 0.95rem `--font-display`, `--color-muted`, ellipsis.

Tokens: spacing `--space-md` (stage to controls), `--space-sm`; type `--font-display`; colours `--color-white` (print),
`--color-ivory` @ .94 (button fill), `--color-rule` (button border 1.5px), `--color-indigo-deep` (icon), `--color-sky-blue` (focus ring 3px, offset 2px).
Buttons: round, 44x44 wide; below 761 px `.gallery__btn` uses the visually-hidden clip pattern and on `:focus-visible`
becomes visible 48x48, absolutely placed at the stage's left/right edge, vertically centred (never `display:none`/`hidden`)., icon 22px, hover fill `--color-white` + border `--color-wine`, `:active` scale .94.

Focus order: current slide link (single tab stop, roving) -> ◀ -> ▶ (also on narrow, where they appear on focus).
Keys while focus is inside `.gallery`: ArrowLeft/ArrowRight prev/next (focus follows when it was on a slide), Home/End first/last, Enter on slide = W2.
Accessible names: section `Album ảnh cưới` (roledescription `carousel`); slide `Ảnh {k} / {n}` (roledescription `slide`);
link `Xem ảnh lớn: {caption}` (fallback `Xem ảnh lớn {k}`); buttons `Ảnh trước`, `Ảnh tiếp theo`. No Pause/Play control (owner decision, design.md §4).
Live region text `Ảnh {k} / {n}: {caption}`; `aria-live="off"` while autoplaying, `polite` otherwise.

States:
- W1a 0 photos: existing `.gallery__empty` pill, no carousel.
- W1b 1 photo: centre print only, controls hidden, no autoplay, link still opens W2.
- W1c reduced motion: no 3D (`--o`, `--s` ignored): only current slide shown, flat, centred; others opacity 0; no autoplay; ◀ ▶ as in W1.
- W1d no JS (`html.no-js`): stage becomes `display:flex; overflow-x:auto; scroll-snap-type:x mandatory; gap: var(--space-sm)`, slides static `flex: 0 0 var(--g-w)`, controls stay `hidden`.

### W2 Lightbox (AC4)
Components: `<dialog class="gallery__lightbox">` · `.gallery__lb-close` · `.gallery__lb-prev` / `-next` · `.gallery__lb-figure` (img + figcaption + counter `3 / 7`).

Narrow (375):
```
┌───────────────────────────────────┐ backdrop rgba(9,19,38,.92), safe-area padding
│                              (✕)  │ 44px, top/right max(12px, env(safe-area-inset-*))
│                                   │
│ ┌───────────────────────────────┐ │ img max 100vw - 24px x 72svh, object-fit contain
│ │            photo 3            │ │
│ └───────────────────────────────┘ │
│        Lễ ăn hỏi · 3 / 7          │ ivory, italic --font-display 1.05rem, counter --color-cream .8
│        (◀)            (▶)         │ 48px, bottom row
└───────────────────────────────────┘
```
Wide (1280):
```
┌──────────────────────────────────────────────────────────┐
│                                                     (✕)  │
│ (◀)        ┌──────────────────────────────┐         (▶)  │ prev/next vertically centred at the sides, 52px
│            │           photo 3            │              │ img max 86vw x 82svh
│            └──────────────────────────────┘              │
│                  Lễ ăn hỏi · 3 / 7                        │
└──────────────────────────────────────────────────────────┘
```
Lightbox buttons: ivory icon on `rgba(253,251,247,.12)` fill, 1.5px `rgba(253,251,247,.5)` border; focus ring 3px `--color-sky-blue`.
Focus order: ✕ (initial focus) -> ◀ -> ▶ (Tab trapped by `showModal`). Keys: ArrowLeft/Right, Esc closes. Swipe = prev/next.
Accessible names: dialog `Xem ảnh lớn`; `Đóng`; `Ảnh trước`; `Ảnh tiếp theo`; img alt = caption. On close focus -> current slide link.
States: W2a single photo (◀ ▶ hidden) · W2b image loading (frame shows the already-loaded slide `src` first, then swaps to the 100vw srcset).

### Icons (inline SVG in `gallery.partials.ts`, `viewBox="0 0 24 24"`, `fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"`)
| name | path | used by |
|---|---|---|
| chevron-left | `M15 5.5 8.5 12l6.5 6.5` | ◀ carousel + lightbox |
| chevron-right | `M9 5.5 15.5 12 9 18.5` | ▶ carousel + lightbox |
| close | `M6.5 6.5l11 11M17.5 6.5l-11 11` | lightbox ✕ |
Thin line icons match the hairline rules of the card design; no icon library.

## Motion

Implementation: CSS transitions on `transform`/`opacity` (carousel), Web Animations API for the lightbox
(open/close, so close can finish before `dialog.close()`). No layout properties are ever transitioned.

| id | trigger | element | property: from → to | duration | easing | delay / stagger | interrupt | reduced motion | intent |
|---|---|---|---|---|---|---|---|---|---|
| M1 | section first ≥ 35 % in view (IO, once) | `.gallery__stage` | `opacity 0→1`, `translateY 24px→0` | `--dur-slow` | `--ease-out` | — | one-shot; never replays | `opacity 0→1` `--dur-fast`, no translate | AC1 "dealt from a stack" |
| M1.1 | same | `.gallery__item` shown slides | from stacked (`--o`,`--s` treated as 0, z kept) to coverflow position; `opacity 0→target` | `--dur-slow` | `--ease-out` | `calc(var(--a) * var(--stagger))`, max 2 steps | a user move during M1.1 retargets (CSS transition) | none (end state) | AC1 |
| M2 | goTo (◀ ▶, keys, autoplay, tap neighbour, swipe commit) | every `.gallery__item` | `transform` to new offset; `opacity` to new target | `--dur-gallery` | `--ease-in-out` | — | new goTo retargets from the current value (CSS transition); no queue | only current slide visible; `opacity` cross-fade `--dur-fast` `--ease-in-out`, no transform | AC2, AC3 "album turning" |
| M2.1 | same | `.gallery__print::after` veil | `opacity` to `min(a*.22,.44)` | `--dur-gallery` | `--ease-in-out` | — | retargets | none (veil hidden) | AC1 |
| M2.2 | same | `figcaption` | `opacity 0↔1` | `--dur-slow` | `--ease-in-out` | 0 | retargets | same, `--dur-fast` | AC1 |
| M2.3 | slide offset wraps (|Δo| > 1, `data-wrap`) | that slide | `opacity` only (transform jumps) | `--dur-base` | `--ease-in-out` | — | — | same | AC2 no fly-across |
| M3 | pointer drag on stage (touch/pen/mouse) | all shown slides via `--drag` | `translateX 0 → dx * 0.35`, clamped ±`--g-step`/2 | none (follows finger, rAF write) | — | — | release: commit -> M2 + `--drag → 0`; cancel -> `--drag → 0` with `--dur-base` `--ease-out` | no follow; commit only | AC3 "gesture answered" |
| M4 | press / hover on `.gallery__btn`, lightbox buttons | button | `:active scale 1→.94`; hover `background-color`, `border-color` | `--dur-instant` (scale), `--dur-fast` (colours) | `--ease-out` | — | follows pointer state | scale off; colours instant | AC3 feedback |
| M5 | open lightbox | `::backdrop` + `.gallery__lightbox` | backdrop `opacity 0→1`; figure `opacity 0→1`, `scale .94→1` | `--dur-slow` | `--ease-out` | — | close during open reverses from current (`animation.reverse()`) | `opacity 0→1` `--dur-fast`, no scale | AC4 "grows out of the page" |
| M6 | close (✕, Esc, backdrop click) | same | `opacity 1→0`, figure `scale 1→.97` | `--dur-base` | `--ease-in` | — | reopen during close reverses | `opacity 1→0` `--dur-fast` | AC4 "returns calmly" |
| M7 | prev/next inside lightbox | `.gallery__lb-figure img` | `opacity 0→1`, `translateX ±16px→0` (direction of travel) | `--dur-base` | `--ease-out` | — | new step cancels and restarts from current | `opacity` only `--dur-fast` | AC4 |

Behaviour constants (not animation durations; exported from `gallery.ts`, listed in `knowledge/ui/motion.md`):
autoplay interval `AUTOPLAY_MS = 4000`, idle resume `RESUME_MS = 8000`, swipe commit `SWIPE_MIN_PX = 40`, tap `TAP_MAX_PX = 8`.

New motion tokens in this change (first tokens in the project; `knowledge/ui/motion.md`; declared in `gallery.css :root`):
`--dur-instant 100ms`, `--dur-fast 150ms`, `--dur-base 200ms`, `--dur-slow 300ms`, `--dur-gallery 600ms` (coverflow move only, owner 2026-11-29), `--ease-in cubic-bezier(0.4, 0, 1, 1)`,
`--ease-in-out cubic-bezier(0.4, 0, 0.2, 1)`, `--stagger 40ms`. Reused: `--ease-out` (`main.css:40`, `cubic-bezier(0.22, 1, 0.36, 1)`).
