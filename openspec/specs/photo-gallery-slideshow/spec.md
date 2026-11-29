# photo-gallery-slideshow Specification

## Purpose
Shows the announcement page's gallery photos as one Coverflow slideshow: a centred photo with tilted neighbours, button/keyboard/swipe/tap navigation, in-view autoplay with pauses, a full-screen lightbox, roving-focus accessibility, and a reduced-motion cross-fade form, with motion only on composited properties and timed by the motion tokens.

## Requirements

### Requirement: Coverflow Album Layout
The announcement page (`index.html`) SHALL render the gallery photos (`placement = 'gallery'`, in `sort_order`) inside `#gallery` as a coverflow carousel: the current photo large in the centre and its neighbours tilted back into depth, each print keeping the stored aspect ratio, with no dot indicators and no page horizontal overflow.

#### Scenario: gallery.layout.render — N photos become one carousel
- **GIVEN** 7 gallery photos
- **WHEN** `index.html` is rendered
- **THEN** `#gallery` SHALL contain one `section.gallery` with `aria-roledescription="carousel"` and 7 `.gallery__item` slides with `aria-roledescription="slide"` labelled `Ảnh k / 7`
- **AND** each `.gallery__print` SHALL carry the stored variant's `aspect-ratio`, each `.gallery__open` SHALL link to the photo's `lg` jpg, and no gallery element SHALL carry `data-scroll-progress`

#### Scenario: gallery.layout.coverflow — centre and tilted neighbours
- **GIVEN** the album is in view without reduced motion on 390x844 and 1920x1080
- **THEN** the first photo SHALL be centred with `rotateY` 0 and its neighbours SHALL be transformed with a non-zero `rotateY` and negative `translateZ`
- **AND** at 390x844 only offsets ±1 SHALL be visible, at 1920x1080 offsets ±2, others SHALL have opacity 0
- **AND** the document `scrollWidth` SHALL not exceed `innerWidth` and no dot indicators SHALL be rendered

#### Scenario: gallery.layout.empty — no photos
- **WHEN** there are 0 gallery photos
- **THEN** the page SHALL show `.gallery__empty` "Album ảnh cưới sẽ sớm được cập nhật." and no carousel

#### Scenario: gallery.layout.single — one photo
- **WHEN** there is 1 gallery photo
- **THEN** the photo SHALL be shown centred, `.gallery__controls` SHALL stay hidden and autoplay SHALL not run

#### Scenario: gallery.layout.nojs — strip without JavaScript
- **GIVEN** JavaScript is disabled
- **THEN** the photos SHALL be shown as a horizontally scrollable snap strip inside the section, controls SHALL be hidden, each photo link SHALL open the image, and the page SHALL have no horizontal overflow

### Requirement: Slide Navigation
The carousel SHALL move to the previous or next photo (wrapping around) via ◀ ▶ buttons, ArrowLeft/ArrowRight keys, Home/End keys, a horizontal swipe on the stage, and a tap on a visible neighbour, without blocking vertical page scrolling.

#### Scenario: gallery.nav.buttons — ◀ ▶ move one photo
- **WHEN** the guest activates `Ảnh tiếp theo` on photo 7 of 7
- **THEN** photo 1 SHALL become current; **WHEN** the guest then activates `Ảnh trước` **THEN** photo 7 SHALL become current

#### Scenario: gallery.nav.keys — arrow, Home and End keys
- **GIVEN** focus is on the current slide link
- **WHEN** the guest presses ArrowRight, then End, then Home
- **THEN** photos 2, 7 and 1 SHALL become current in turn and focus SHALL follow to the new current slide link

#### Scenario: gallery.nav.swipe — horizontal swipe changes photo, vertical scroll still works
- **GIVEN** the mobile viewport
- **WHEN** the guest drags the stage left by at least 40 px with mostly horizontal movement
- **THEN** the next photo SHALL become current and the click after the drag SHALL not open the lightbox
- **AND WHEN** the guest drags mostly vertically **THEN** the page SHALL scroll and the current photo SHALL not change

#### Scenario: gallery.nav.tap-neighbour — tapping a neighbour centres it
- **WHEN** the guest taps the visible neighbour at offset +1
- **THEN** that photo SHALL become current and the lightbox SHALL stay closed

### Requirement: Autoplay With Pauses
The carousel SHALL advance to the next photo every 4000 ms while in view, and SHALL not advance while the pointer hovers it, while focus is inside it, while the tab is hidden, while less than 35 % of it is in view, while the lightbox is open, for 8000 ms after any manual move, or when `prefers-reduced-motion: reduce` is active.

#### Scenario: gallery.autoplay.advance — advances every 4 s in view
- **GIVEN** the album is in view, untouched, without reduced motion
- **WHEN** 4000 ms pass
- **THEN** photo 2 SHALL become current

#### Scenario: gallery.autoplay.pause-interaction — hover, focus and manual moves pause it
- **WHEN** the pointer hovers the carousel or focus is inside it for more than 4000 ms
- **THEN** the current photo SHALL not change
- **AND WHEN** the guest moves manually **THEN** autoplay SHALL resume only after 8000 ms without interaction

#### Scenario: gallery.autoplay.offscreen — never advances unseen
- **WHEN** the album is scrolled out of view or the document is hidden for more than 4000 ms
- **THEN** the current photo SHALL not change

#### Scenario: gallery.autoplay.no-toggle — no Pause/Play control
- **WHEN** the carousel is rendered with more than one photo
- **THEN** no Pause/Play control SHALL be present and autoplay SHALL stop only through the pause conditions above

#### Scenario: gallery.nav.narrow-buttons — ◀ ▶ hidden on narrow screens but focusable
- **GIVEN** the 390x844 viewport
- **THEN** `Ảnh trước` and `Ảnh tiếp theo` SHALL be in the DOM, focusable and visually hidden
- **AND WHEN** one receives keyboard focus **THEN** it SHALL become visible at least 44x44 px

### Requirement: Full-Screen Lightbox
Activating the current photo SHALL open it in a full-screen modal dialog with previous/next (buttons, arrow keys, swipe), a caption and a `k / n` counter; Esc, the close button or a backdrop click SHALL close it and return focus to the current slide link, with the carousel showing the photo last viewed.

#### Scenario: gallery.lightbox.open — tap or Enter opens the photo
- **WHEN** the guest taps the centre photo or presses Enter on the current slide link
- **THEN** a modal `dialog` labelled `Xem ảnh lớn` SHALL open with that photo, focus SHALL move to `Đóng`, Tab SHALL stay inside the dialog and the page behind SHALL not scroll

#### Scenario: gallery.lightbox.nav — prev/next inside the lightbox
- **WHEN** the guest presses ArrowRight inside the lightbox on photo 3 of 7
- **THEN** photo 4 SHALL be shown with counter `4 / 7`

#### Scenario: gallery.lightbox.close — Esc closes and restores focus
- **GIVEN** the lightbox was opened on photo 3 and moved to photo 4
- **WHEN** the guest presses Esc
- **THEN** the dialog SHALL close, photo 4 SHALL be current in the carousel and focus SHALL be on its slide link

### Requirement: Carousel Accessibility
The carousel SHALL expose a single tab stop for its photos (roving `tabindex`), hide non-current slides from assistive technology, name every control in Vietnamese, show a visible focus ring, provide 44x44 px minimum targets, and announce the current photo through an atomic live region that is silent while autoplay runs.

#### Scenario: gallery.a11y.roving — one tab stop for the photos
- **WHEN** the carousel is initialised or the current photo changes
- **THEN** exactly one `.gallery__open` SHALL have `tabindex="0"` (the current slide) and all others `tabindex="-1"`, and non-current slides SHALL have `aria-hidden="true"`

#### Scenario: gallery.a11y.live — current photo is announced
- **WHEN** the guest moves to photo 3 of 7 with caption "Lễ ăn hỏi"
- **THEN** `.gallery__status` SHALL read `Ảnh 3 / 7: Lễ ăn hỏi` with `aria-live="polite"`
- **AND WHILE** autoplay is running **THEN** `aria-live` SHALL be `off`

#### Scenario: gallery.a11y.targets — controls are large and visibly focused
- **WHEN** the guest tabs to a control on 390x844 or 1920x1080
- **THEN** every `.gallery__btn` and lightbox button SHALL measure at least 44x44 px and show a 3 px outline on `:focus-visible`

### Requirement: Reduced Motion and Composited Motion
Gallery motion SHALL animate only `transform` and `opacity`, use only the motion tokens of `knowledge/ui/motion.md`, read no layout per animation frame, and under `prefers-reduced-motion: reduce` SHALL show a flat single photo that changes by an opacity cross-fade of at most `--dur-fast`, with no autoplay. The coverflow move SHALL use `--dur-gallery` (600 ms).

#### Scenario: gallery.reduced — flat cross-fade, no autoplay
- **GIVEN** `prefers-reduced-motion: reduce`
- **THEN** the current photo SHALL have no 3D transform, other slides SHALL have opacity 0 and the current photo SHALL not change after 4000 ms
- **AND WHEN** the guest activates `Ảnh tiếp theo` **THEN** the slides SHALL transition only `opacity` with a duration ≤ 150 ms

#### Scenario: ui.gallery.motion.m1 — entrance
- **WHEN** the album first comes ≥ 35 % into view
- **THEN** `.gallery__stage` SHALL transition `opacity` and `transform` for `--dur-slow` with `--ease-out`, and visible slides SHALL fan out with a delay of `--a * --stagger`

#### Scenario: ui.gallery.motion.m2 — photo change
- **WHEN** the current photo changes
- **THEN** each `.gallery__item` SHALL transition only `transform` and `opacity` for `--dur-gallery` (600 ms) with `--ease-in-out`, a wrapping slide SHALL transition only `opacity` for `--dur-base`, and no layout property SHALL be transitioned

#### Scenario: ui.gallery.motion.m3 — drag follow
- **WHEN** the guest drags the stage
- **THEN** slides SHALL follow by `dx * 0.35` clamped to half a step with no transition, and on release without commit return to 0 over `--dur-base`

#### Scenario: ui.gallery.motion.m5-m6 — lightbox open and close
- **WHEN** the lightbox opens **THEN** backdrop and figure SHALL animate `opacity` (and figure `scale .94→1`) for `--dur-slow` `--ease-out`
- **AND WHEN** it closes **THEN** they SHALL animate `opacity` (figure `scale 1→.97`) for `--dur-base` `--ease-in` before the dialog closes

#### Scenario: ui.gallery.motion.m7 — lightbox photo change
- **WHEN** the lightbox moves to another photo
- **THEN** the image SHALL animate `opacity 0→1` and `translateX ±16px→0` for `--dur-base` `--ease-out`
