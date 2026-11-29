## 1. Fix build target

- [x] 1.1 Dev server default build dir is docs/
  - Scenarios: publishing.dev.default-dist
  - Files: src/backend/server.ts, tests/unit/dist-dir.test.ts
  - Test: `npx vitest run tests/unit/dist-dir.test.ts`
  - Depends: —
  - UI: —
  - Done when: exported pure `resolveDistDir(env, root)` returns `docs/` by default (WEDDING_DIST wins), `main()` uses it, log says `docs/ rebuilt`; test is RED first; test writes nothing to disk.

- [x] 1.2 Deploy script commits docs/ on main
  - Scenarios: publishing.deploy.commit, publishing.deploy.unchanged, publishing.deploy.missing-page
  - Files: scripts/deploy.sh, tests/integration/deploy-script.test.ts
  - Test: `npx vitest run tests/integration/deploy-script.test.ts`
  - Depends: —
  - UI: —
  - Done when: test copies deploy.sh into a temp git repo (bare temp remote, branch main, `SKIP_BUILD=1`), asserts commit/CNAME/.nojekyll/remote main, unchanged -> no new commit, missing page -> non-zero; script has no gh-pages/DEPLOY_REPO/rsync/clone, pushes only `origin main`; real `docs/` untouched by tests.

- [x] 1.3 Docs sync
  - Scenarios: —
  - Files: .claude/orchestra.md, README.md (only if it mentions dist/ or gh-pages)
  - Test: `npm run typecheck && npm test && openspec validate --all --strict`
  - Depends: 1.1, 1.2
  - UI: —
  - Done when: deploy row in the profile says `npm run deploy`; no remaining `gh-pages` / dev `dist/` mentions.
