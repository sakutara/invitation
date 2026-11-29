---
type: Architecture
title: As-is architecture (2026-11-29)
description: Modules, data store, build/deploy flow, public-site motion and gallery code, test counts and known debt of the wedding webapp.
tags: [architecture, as-is, gallery, scroll-motion]
status: draft
generated: { by: claude-opus-5-5, at: 2026-11-29T00:00:00Z }
sources:
  - id: profile
    resource: /.claude/orchestra.md
  - id: spec-frontend
    resource: /openspec/specs/wedding-frontend-pages/spec.md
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
| Templates | `src/frontend/templates/` | `index.template.ts`, `invite.template.ts`, `rsvp.template.ts`, `envelope.partials.ts` (envelope scene, schedule, families, story+gallery, countdown, music), `partials.ts` (`picture()`, `variant()`, `firstPhoto()`) |
| Page scripts | `src/frontend/scripts/` | entries `index.ts`, `invite.ts`, `rsvp.ts`; shared `envelope-page.ts`, `scroll-scene.ts`, `parallax.ts`, `reveal.ts`, `music.ts`, `map-popup.ts`, `rsvp-send.ts` |
| Styles | `src/frontend/styles/main.css` (756 lines) | whole public-site CSS |
| Apps Script | `src/gas/Code.gs` | RSVP upsert into Google Sheet |

## Key flows
- Edit in CMS -> `db.ts` emits mutation -> `cms.ts` rebuilds into `distDir` (`server.ts:438` default `dist/`).
- Publish: `WEDDING_DIST=docs npm run build` (`scripts/build.ts`, default `docs/`) -> commit `docs/` on main -> GitHub Pages (`docs/CNAME` invitation.fiddle.vn).
- Legacy publish path still present: `scripts/deploy.sh` -> gh-pages branch (open question in profile).

## Photo gallery (target of the 3D-slideshow change)
- Data: `photos` rows with `placement = 'gallery'`, ordered by `sort_order` (`PhotoPlacement` in `src/shared/types.ts:217`).
- Markup: `src/frontend/templates/index.template.ts:13-31` — `<div class="gallery">` of `<figure class="gallery__item">` with inline `aspect-ratio`, tilt `--r` from a fixed `TILTS` list, `--i` (column index), `data-scroll-progress data-scroll-span="0.6"`, `picture()` with sizes `100vw/50vw/33vw`; empty state `.gallery__empty`.
- Placement: inside `storySection()` `src/frontend/templates/envelope.partials.ts:321-334` as `#gallery.gallery-wrap`, announcement page (`index.html`) only.
- Styles: `src/frontend/styles/main.css:652-665` — 3-column grid (2 at <=760px, 1 at <=380px), "print" frame via multi box-shadow, entrance driven by `--sp` (opacity + translate + rotate).
- No JS of its own; motion comes from `scroll-scene.ts` (`--sp`). Covered by e2e `tests/e2e/wedding-webapp.spec.ts:36` (expects 7 `.gallery__item`), unit `tests/unit/index-template.test.ts`.

## Scroll motion (target of the jank change)
Three independent systems, each with its own `scroll`/`resize` listener and rAF:
1. `src/frontend/scripts/scroll-scene.ts` (via `envelope-page.ts:40`, both envelope pages): sticky scene `[data-scroll-scene]` (envelope, `main.css:319-321`, height 680svh) writes `--scene,--cover,--stage,--flap,--rise,--fan,--read` on the scene root; every `[data-scroll-progress]` element (10 occurrences across templates) gets `--sp`. Each frame calls `getBoundingClientRect()` on the scene and every tracked element, then eases values (`follow`, half-life 70ms) and keeps looping rAF until settled. Consumers: `.rise` (`main.css:529`), stamps, calendar heart, hang-tag, gallery items, envelope parts (`main.css:318-527`).
2. `src/frontend/scripts/parallax.ts` (`index.ts:7`, `invite.ts:198`): `[data-parallax-speed]` layers, IntersectionObserver-gated, writes `--parallax-y` -> `translate3d` (`main.css:84-96`).
3. `src/frontend/scripts/reveal.ts`: `.reveal` fade-in (`main.css:741`); no template currently emits `.reveal`, so it is effectively unused.
Observed properties relevant to jank (not yet measured): animated elements carry `filter: drop-shadow(...)` and per-frame `brightness(calc(var(--flap)...))` (`main.css:381-382`); large-blur `box-shadow` on moving gallery prints and cards; CSS variables on a scene root re-style the whole subtree each frame; layout reads for all tracked elements every frame (only off-screen ones beyond ±1 viewport skipped).
Reduced motion: both scripts pin values (`--sp`/phases = 1, parallax 0) — `okf/design_tokens.md` "Parallax Transition Policy".

## Tests (2026-11-29, main)
- `npm test`: 28 files, 367 tests, all pass. `npm run typecheck`: clean.
- `npm run test:e2e`: 15 tests x 2 projects; 26 pass, 4 fail (both viewports): `:36` expects `a[data-cta="rsvp"]` (template now emits `data-cta="rsvp-bottom"`); `:50` expects `[data-parallax-speed="-0.15"]` in `#story` (story bg is now `0.25`, `envelope.partials.ts:325`).
- `openspec validate --all --strict`: 6/6 pass.

## Known debt / work in progress
- 4 stale e2e tests (above).
- `openspec/changes/build-wedding-webapp/` not archived (16 tasks done, 0 open); main specs already exist in `openspec/specs/`.
- DB has no schema version table; migrations are inline in the `WeddingDb` constructor.
- Two deploy paths (`scripts/deploy.sh` gh-pages vs main:/docs) and two build targets (`dev` -> `dist/`, `build` -> `docs/`).
- `reveal.ts` unused by templates. Uncommitted at discovery time: `scripts/build.ts` default -> docs, `.gitignore` additions, removed `.claude/commands/opsx/*` and `.claude/skills/openspec-*`.
