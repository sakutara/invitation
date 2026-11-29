---
type: Architecture
title: As-is architecture (2026-11-29, after gallery-3d-slideshow, fix-scroll-jank, fix-build-target)
description: Modules, data store, build/deploy flow, Coverflow gallery, scroll-scene motion, test counts and known debt of the wedding webapp.
tags: [architecture, as-is, gallery, scroll-motion]
status: draft
generated: { by: claude-opus-5-5, at: 2026-11-29T00:00:00Z }
sources:
  - id: profile
    resource: /.claude/orchestra.md
  - id: spec-frontend
    resource: /openspec/specs/wedding-frontend-pages/spec.md
  - id: spec-gallery
    resource: /openspec/specs/photo-gallery-slideshow/spec.md
  - id: spec-publishing
    resource: /openspec/specs/site-publishing/spec.md
---

# As-is architecture

Facts only; every item points at a file. Not a PWA (see profile, "Stack and hard constraints").

## Modules
| module | path | role |
|---|---|---|
| CMS server | `src/backend/server.ts` (port 4321), `src/backend/admin.html`, `src/backend/admin/` | local admin UI + JSON API; previews the built site under `/site/` |
| CMS core | `src/backend/cms.ts` | wires DB + builder; rebuilds on every DB mutation (debounced) |
| Data store | `src/backend/db.ts` | `node:sqlite`, WAL; tables `kv` (config, seating_zones, seating_layout, playlist as JSON), `photos`, `guests`. No schema version: `CREATE TABLE IF NOT EXISTS` + ad-hoc `ALTER TABLE photos ADD COLUMN crop` |
| Static builder | `src/backend/static-builder.ts` | renders 3 pages + legacy redirects (`invite.html`, `rsvp.html`), writes `assets/data/{wedding-data,guests-map}.json`, `wedding.ics`, copies `main.css`, esbuild-bundles `index/invite/rsvp` scripts, mirrors images/maps/music |
| Image pipeline | `src/backend/image-processor.ts` | sharp; EXIF rotate, focal/crop, tiers sm 640 / md 1024 / lg 1440 / fhd 1920 (`src/shared/types.ts:112`), webp + jpg |
| Other backend | `bulk-card-generator.ts`, `bulk-studio.ts`, `sheets-sync.ts`, `map-preview.ts`, `music-routes.ts`, `seating-routes.ts` | cards, Google Sheets/Form sync, maps, music, seating |
| Shared | `src/shared/*.ts` | types, routes (`routes.ts`), guest codec, formatters, Vietnamese line-wrap (`vi-wrap.ts`) |
| Templates | `src/frontend/templates/` | `index.template.ts`, `invite.template.ts`, `rsvp.template.ts`, `envelope.partials.ts` (envelope scene, schedule, families, story+gallery, countdown, music), `gallery.partials.ts` (`gallerySlideshow()`), `partials.ts` (`picture()`, `variant()`, `firstPhoto()`) |
| Page scripts | `src/frontend/scripts/` | entries `index.ts`, `invite.ts`, `rsvp.ts`; `gallery.ts`; shared `envelope-page.ts`, `scroll-scene.ts`, `parallax.ts`, `reveal.ts`, `music.ts`, `map-popup.ts`, `rsvp-send.ts` |
| Styles | `src/frontend/styles/main.css` (760 lines), `gallery.css` (503 lines) | public-site CSS (gallery in its own file) |
| Apps Script | `src/gas/Code.gs` | RSVP upsert into Google Sheet |

## Key flows
- Edit in CMS -> `db.ts` emits mutation -> `cms.ts` rebuilds into `distDir` (`server.ts:443` `resolveDistDir`, default `docs/`).
- Publish: `npm run deploy` (`scripts/deploy.sh`) -> build into `docs/` -> commit `docs/` on main -> push -> GitHub Pages (`docs/CNAME` invitation.fiddle.vn).

## Photo gallery (Coverflow slideshow, change `gallery-3d-slideshow`, archived 2026-11-29)
- Spec: `openspec/specs/photo-gallery-slideshow/spec.md`; UI/motion: `openspec/changes/archive/2026-11-29-gallery-3d-slideshow/ui.md`.
- Data: `photos` rows with `placement = 'gallery'`, ordered by `sort_order` (`src/shared/types.ts`).
- Markup: `gallerySlideshow()` in `src/frontend/templates/gallery.partials.ts` — `<section class="gallery" data-gallery aria-roledescription="carousel">`, `.gallery__stage` of `<figure class="gallery__item">` slides (roving `tabindex`, `aria-hidden` off-centre), `.gallery__controls` (hidden until JS), empty state `.gallery__empty`. Used by `index.template.ts` inside `storySection()` (`envelope.partials.ts`), `index.html` only; page links `assets/css/gallery.css`.
- Script: `src/frontend/scripts/gallery.ts` (`initGallery`, called from `index.ts`): coverflow offsets, buttons/keys/swipe/tap, autoplay (in view only, paused on hover/focus/manual move), lightbox, reduced-motion cross-fade. Constants `AUTOPLAY_MS`, `RESUME_MS`, `SWIPE_MIN_PX`, `TAP_MAX_PX`, `DRAG_FACTOR`, `ENTER_THRESHOLD`, `ENTER_MS`.
- Styles: `src/frontend/styles/gallery.css` (own file; declares the motion tokens in `:root`, see `knowledge/ui/motion.md`); the builder copies every `src/frontend/styles/*.css` into `assets/css/` (`static-builder.ts:129`).
- The gallery no longer uses `data-scroll-progress` / `--sp`; its motion is entirely its own (transform/opacity).
- Tests: unit `tests/unit/gallery-{math,css,css-motion,init,pointer,autoplay,lightbox}.test.ts`, `index-template.test.ts`; e2e `tests/e2e/wedding-webapp.spec.ts` (layout, nav, a11y, autoplay, lightbox, reduced motion, motion rows).

## Scroll motion (change `fix-scroll-jank`, archived 2026-11-29)
Spec: `openspec/specs/wedding-frontend-pages/spec.md` "Scroll-Linked Motion Tracks Scroll Position Directly".
1. `src/frontend/scripts/scroll-scene.ts` (via `envelope-page.ts`, both envelope pages) keeps the JS path. Progress is a pure function of `scrollY` (no easing / catch-up frames: zero lag). Geometry is read only in `measure()` on load/resize (offsets cached); the scroll frame calls `getBoundingClientRect` zero times (no forced layout). Phase variables are written only on their consumers (`PHASE_CONSUMERS`): `--scene` and `--stage` live on the `.scene` stage, never on the `[data-scroll-scene]` root. Tracked `[data-scroll-progress]` elements (9 in templates: sections in `envelope.partials.ts`, `invite.template.ts`) get `--sp`.
2. `src/frontend/scripts/parallax.ts`: `[data-parallax-speed]` layers -> `--parallax-y` -> `translate3d`.
3. `src/frontend/scripts/reveal.ts`: `.reveal` fade-in; no template emits `.reveal` (unused).
Reduced motion: phases and `--sp` pinned to 1, parallax 0 — `okf/design_tokens.md` "Parallax Transition Policy". Unit: `tests/unit/scroll-scene.test.ts`.

## Publishing (change `fix-build-target`, archived 2026-11-29)
Spec: `openspec/specs/site-publishing/spec.md`. Build and dev server write into `docs/`; `npm run deploy` (`scripts/deploy.sh`) builds, checks the 3 pages exist, writes `docs/CNAME` + `docs/.nojekyll`, commits only `docs/` on main and pushes `origin main`; refuses off main. The gh-pages path is gone.

## Tests (2026-11-29, main at bda59c3)
- `npm test`: 40 files, 555 tests, all pass. `npm run typecheck`: clean.
- `npm run test:e2e`: 87 passed, 3 skipped (mobile-390x844 + fullhd-1920x1080).
- `openspec validate --all --strict`: 8/8 pass (7 specs + `build-wedding-webapp`).

## Known debt / work in progress
- `scripts/deploy.sh` exits 0 ("Nothing changed") without pushing when `docs/` is unchanged, even if local `main` is ahead of `origin/main` — source commits stay unpushed.
- Gallery: releasing a drag inside the entrance window (`ENTER_MS`) snaps back over 0.3s instead of `--dur-base` (200ms) (`gallery.ts` / `gallery.css`).
- Neither the gallery nor the scroll scene has been checked in iOS Safari (e2e is chromium only).
- `openspec/changes/build-wedding-webapp/` not archived (0 open tasks); its main specs already exist.
- DB has no schema version table; migrations are inline in the `WeddingDb` constructor.
- `reveal.ts` unused by templates. Older `main.css` timings (0.25s/0.7s/0.9s) not migrated to motion tokens.
