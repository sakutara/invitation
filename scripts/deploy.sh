#!/usr/bin/env bash
# Publish the public site. GitHub Pages serves main:/docs for https://invitation.fiddle.vn, so this
# builds into docs/, makes sure docs/CNAME and docs/.nojekyll are present, commits docs/ on main and
# pushes origin main. Nothing else is committed or pushed. data/ (SQLite, guest phones/emails,
# original photos) and the source never leave this machine.
#
#   npm run deploy                 # build into docs/, then commit + push
#   SKIP_BUILD=1 npm run deploy    # publish the docs/ that is already there
set -euo pipefail

DOMAIN="invitation.fiddle.vn"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DOCS="$ROOT/docs"

cd "$ROOT"
branch="$(git rev-parse --abbrev-ref HEAD)"
if [ "$branch" != "main" ]; then
  echo "Refusing to deploy: current branch is '$branch', not main." >&2
  exit 1
fi

if [ -z "${SKIP_BUILD:-}" ]; then
  WEDDING_DIST=docs npm run --silent build
fi

for page in index.html thiep-moi/index.html dang-ky/index.html chuc-phuc/index.html; do
  [ -f "$DOCS/$page" ] || { echo "Missing $DOCS/$page — build failed?" >&2; exit 1; }
done

printf '%s\n' "$DOMAIN" > "$DOCS/CNAME"
: > "$DOCS/.nojekyll"

git add -A -- docs
if git diff --cached --quiet -- docs; then
  echo "Nothing changed — https://$DOMAIN is already up to date."
  exit 0
fi

# Pathspec commit: only docs/ goes in, even if other files are staged.
git commit --quiet -m "deploy: publish docs $(date '+%Y-%m-%d %H:%M:%S')" -- docs
git push --quiet origin main
echo "Published to https://$DOMAIN (GitHub Pages needs ~1 minute to update)."
