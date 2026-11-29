# Orchestra project profile

Every orchestra agent reads this file first. It is the ONLY place for project-specific facts:
the agents and the default stack (`~/.claude/skills/orchestra/references/pwa-stack.md`) are
generic. Write here only what is specific to this project or overrides a default (with the
decision that allows it). The SA fills it in during discovery; the owner approves it.

Profile written by SA discovery 2026-11-29 (status: draft until the owner approves).

## Project
- name: wedding-webapp (`package.json`)
- what it is / who uses it: Vietnamese wedding webapp. The couple run a **local CMS** (Node HTTP
  server `src/backend/server.ts`, admin UI `src/backend/admin*`, SQLite `data/wedding.db` via
  `node:sqlite`) and a **static builder** (`src/backend/static-builder.ts`) renders the public site
  for guests: `index.html` (announcement / Báo hỉ), `thiep-moi/` (personalised invitation),
  `dang-ky/` (RSVP), plus `assets/` (css, js bundles, images, maps, music, data JSON). Public site
  is served at https://invitation.fiddle.vn (GitHub Pages, `docs/CNAME`).
- status: running (since 2026-11, initial commit `60d3b21`; first orchestra run 2026-11-29)

## Stack and hard constraints
- **Deviation from the default PWA stack (owner-confirmed):** this is NOT a PWA. No service
  worker, no IndexedDB/Dexie, no offline sync, no React. The public site is server-rendered at
  build time from TypeScript template-literal templates (`src/frontend/templates/*.ts`) plus small
  vanilla-TS page scripts (`src/frontend/scripts/*.ts`) bundled by esbuild inside the builder.
- Public-site CSS is one hand-written file `src/frontend/styles/main.css` (custom properties,
  no Tailwind). Tailwind v4 is used ONLY for the admin UI (`src/backend/admin/tailwind.css` ->
  `admin.css`, `npm run build:admin-css`). Don't introduce Tailwind into the public site.
- Data lives only in local SQLite (`data/` is gitignored: DB, guest phones/emails, original
  photos). Only the built site leaves the machine. Never commit `data/`.
- Public site must stay fully static and relative-linked (`src/shared/routes.ts`), working at the
  domain root and under the CMS preview path `/site/`.
- Motion: every scroll effect must honour `prefers-reduced-motion` (parallax offsets = 0px,
  scroll progress pinned to 1) — `okf/design_tokens.md` "Parallax Transition Policy".
- Fluid layout 360px..1920px (`okf/design_tokens.md`); e2e viewports 390x844 and 1920x1080.
- Node >= 22.13 (`node:sqlite`). No new runtime dependencies unless the task names them
  (current deps: nodemailer, qrcode, sharp).
- Commit directly on `main` and push; never create branches (owner standing rule).

## Commands (run from the repo root or a worktree)
| purpose | command |
|---|---|
| install deps | `npm install` |
| typecheck | `npm run typecheck` (verified, clean) |
| unit tests (all) | `npm test` (vitest; verified 28 files / 367 tests pass) |
| unit tests, capped workers | `npx vitest run --maxWorkers=2` |
| single test file | `npx vitest run <file>` |
| lint | none configured |
| e2e | `npm run test:e2e` (playwright, chromium, projects mobile-390x844 + fullhd-1920x1080; builds a fixture site into `dist-e2e/` via `scripts/e2e-fixture.ts`) — verified 26 pass / **4 fail** on main (see Known debt) |
| e2e ports | 4173 (override with `E2E_PORT`); CMS dev server 4321 (`PORT`) |
| build | `WEDDING_DIST=docs npm run build` (writes the public site into `docs/`; `scripts/build.ts` default is now `docs/`) |
| main check (after each merge) | `npm run typecheck && npm test && openspec validate --all --strict` (+ `npm run test:e2e` when anything under `src/frontend/` changed) |
| deploy | `WEDDING_DIST=docs npm run build`, then `git add docs && git commit && git push origin main` |

## Artifacts (where each role writes)
| artifact | path | validate |
|---|---|---|
| BR (PO) | `openspec/changes/<id>/proposal.md` | `openspec validate <id> --strict` |
| phases / roadmap (PO) | `openspec/changes/<id>/proposal.md` (section "Phases") | — |
| EA (SA) | `openspec/changes/<id>/design.md` (+ `ui.md` for UI changes) | `openspec validate <id> --strict` |
| decisions (SA) | `knowledge/decisions/NNNN-<slug>.md` | `npm test` (okf test does not cover `knowledge/`) |
| knowledge base (SA) | `knowledge/` (orchestra KB: architecture, ui, decisions, log) and `okf/` (legacy domain bundle — file list is pinned by `tests/unit/okf-bundle.test.ts`; adding a file there breaks that test) | `npm test` |
| specs (TL) | `openspec/changes/<id>/specs/<capability>/spec.md` | `openspec validate <id> --strict` |
| tasks (TL) | `openspec/changes/<id>/tasks.md` | — |
| archive / main specs (SA) | `openspec archive <id>` -> `openspec/specs/**`, `openspec/changes/archive/` | `openspec validate --all --strict` |

`openspec` CLI is global (`/opt/homebrew/bin/openspec`), not in node_modules. There is no
`npm run check:okf` script in this project.

## Ownership
- SA-only paths (devs never edit): `.claude/orchestra.md`, `knowledge/**`, `okf/**`,
  `openspec/specs/**`, `openspec/changes/*/design.md`, `openspec/changes/*/ui.md`,
  `src/frontend/images/**` (icons/ornament assets).
- never edit (anyone): `docs/**` by hand (only via the build), `docs/CNAME`, `docs/.nojekyll`,
  `dist-e2e/**`, `src/backend/admin/admin.css` by hand (generated by `build:admin-css`),
  `package-lock.json` by hand.
- secrets / files never to commit: `data/**` (SQLite with guest phones/emails, original media),
  `.env*`, `.claude/settings.local.json`, `.DS_Store`.

## Test conventions
- Unit tests `tests/unit/*.test.ts` (pure functions, templates rendered to strings, jsdom for
  page scripts); integration `tests/integration/*.test.ts` (CMS API, builder, sharp pipeline).
- E2E: single file `tests/e2e/wedding-webapp.spec.ts`, runs on both viewports. Any change under
  `src/frontend/templates/`, `src/frontend/scripts/` or `src/frontend/styles/` needs an e2e
  scenario, incl. a reduced-motion check when it adds motion and a no-horizontal-overflow check.
- Pure maths of motion (progress, easing, phases) lives in exported functions and is unit-tested
  (pattern: `computeParallaxOffset`, `sceneProgress`, `phaseValues` in `tests/unit/parallax.test.ts`,
  `envelope-invite.test.ts`).
- Test names should contain the OpenSpec scenario id/title they cover.

## Deploy
- how: build locally into `docs/` (`WEDDING_DIST=docs npm run build`), commit `docs/` on `main`,
  push; GitHub Pages serves `main:/docs` (`.gitignore` comment, `docs/CNAME`, `docs/.nojekyll`).
  The builder never deletes `CNAME`/`.nojekyll` (it only prunes `assets/images|maps|music`).
- playbook: this section (no separate playbook yet).
- site URL to check: https://invitation.fiddle.vn (+ `/thiep-moi/`, `/dang-ky/`)
- preconditions: `data/wedding.db` and `data/media/` present locally; typecheck + unit tests green.

## Open questions for the owner
1. `scripts/deploy.sh` (`npm run deploy`) still publishes `dist/` to a **gh-pages branch** of
   `git@github.com:sakutara/invitation.git`, contradicting the main:/docs rule. Retire it, or
   point it at docs/? (left unchanged)
2. `npm run dev` (`src/backend/server.ts:438`) auto-builds into `dist/`, not `docs/`; only
   `npm run build` targets `docs/`. Intended?
3. `docs/assets/data/guests-map.json` is published (built from the guest table); confirm it may
   contain only non-personal data before guests are added (currently `{}`).
4. Knowledge base location: new orchestra knowledge in `knowledge/` beside the pinned `okf/`
   bundle — OK, or should `okf/` be extended (needs the okf test updated)?
5. 4 e2e tests fail on main (stale after the redesign) — fix as part of the next frontend change?
