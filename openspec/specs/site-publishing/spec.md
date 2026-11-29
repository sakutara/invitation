# site-publishing Specification

## Purpose
Publishes the statically built public site to GitHub Pages: the build writes into `docs/` on `main` (served at https://invitation.fiddle.vn), the dev server defaults to the same output directory, and `npm run deploy` commits only `docs/` and pushes `origin main` after a missing-page safety check.

## Requirements

### Requirement: Deploy publishes docs on main
`npm run deploy` SHALL build the public site into `docs/`, ensure `docs/CNAME` contains `invitation.fiddle.vn` and `docs/.nojekyll` exists and is empty, commit `docs/` on the current `main` branch and push `main` only.

#### Scenario: publishing.deploy.commit — changed site is committed and pushed
- **GIVEN** a repo on `main` with a remote and a built `docs/` with required pages
- **WHEN** the deploy script runs
- **THEN** one commit touching only `docs/` is created on `main`, `docs/CNAME` is `invitation.fiddle.vn`, `docs/.nojekyll` is empty, and the remote `main` equals local `main`
- **AND** no other branch or ref is pushed

#### Scenario: publishing.deploy.unchanged — nothing to publish
- **WHEN** the deploy script runs and `docs/` has no changes
- **THEN** it exits 0 without creating a commit or pushing

#### Scenario: publishing.deploy.missing-page — safety check
- **WHEN** `docs/index.html`, `docs/thiep-moi/index.html` or `docs/dang-ky/index.html` is missing
- **THEN** the script exits non-zero before committing or pushing

### Requirement: Dev server builds into docs
`npm run dev` SHALL default its build output directory to `docs/`, overridable by `WEDDING_DIST`.

#### Scenario: publishing.dev.default-dist — default output dir
- **WHEN** the default dist directory is resolved without `WEDDING_DIST`
- **THEN** it is `<PROJECT_ROOT>/docs`
- **AND** with `WEDDING_DIST=/x` it is `/x`
