# Proposal

## Why
Owner decisions 2026-11-29: the public site is served by GitHub Pages from `main:/docs` (`docs/CNAME` = invitation.fiddle.vn), but `npm run deploy` still builds into `dist/` and pushes to the `gh-pages` branch of another repo, and `npm run dev` rebuilds into `dist/`. Both contradict the owner rule (commit on `main`, no branches) and the orchestra pre-push hook (trunk only).

## What Changes
- `scripts/deploy.sh`: build into `docs/` (`WEDDING_DIST=docs`), ensure `docs/CNAME` and an empty `docs/.nojekyll`, keep the required-pages check, commit `docs/` on `main`, push `origin main` only. Nothing changed -> exit 0, no commit, no push. No gh-pages, no other repo, no other branch.
- `src/backend/server.ts` `main()`: default `distDir` becomes `docs/` (log text `docs/ rebuilt`, comment updated). `WEDDING_DIST` still overrides.
- Verified: no test, playwright config or `dist-e2e` depends on `dist/`. Tests use temp roots and `dist-e2e/` (own dir); they must never write into `docs/`. `dist/` stays in `.gitignore` (harmless).

## Out of scope
`src/frontend` (parallel changes gallery-3d-slideshow, fix-scroll-jank); `scripts/build.ts` (already `docs/`).
