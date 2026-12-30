#!/usr/bin/env bash
set -euo pipefail

site=$(cd "$1" && pwd)
sha=$2
test -s "$site/index.html"
test -d "$site/assets"
unexpected=$(find "$site" ! -type d \( ! -type f -o ! -regex '.*\.\(html\|js\|css\|svg\|woff2\|png\|ico\|webp\|ttf\|pfb\|wasm\)' ! -path '*/pdf/*/LICENSE*.txt' \) -print -quit)
if [[ -n "$unexpected" ]]; then
  echo "Unexpected file in static bundle: $unexpected" >&2
  exit 1
fi

refs=$(git ls-remote --heads origin refs/heads/main refs/heads/frontend-live)
if [[ $(awk '$2=="refs/heads/main"{print $1}' <<<"$refs") != "$sha" ]]; then
  echo 'Skipping superseded release: main has moved.'
  exit 0
fi

# An isolated index prevents the source, workflow and database entering the web root.
export GIT_INDEX_FILE="$RUNNER_TEMP/site.index"
git read-tree --empty
git --work-tree="$site" add -f --all -- .
tree=$(git write-tree)
parents=()
if grep -q 'refs/heads/frontend-live$' <<<"$refs"; then
  git fetch --no-tags --depth=1 origin refs/heads/frontend-live
  if [[ $(git rev-parse 'FETCH_HEAD^{tree}') == "$tree" ]]; then
    echo 'No frontend changes.'
    exit 0
  fi
  parents=(-p FETCH_HEAD)
fi
release=$(git -c user.name='github-actions[bot]' \
  -c user.email='41898282+github-actions[bot]@users.noreply.github.com' \
  commit-tree "$tree" "${parents[@]}" -m "Publish frontend from $sha")
git push origin "$release:refs/heads/frontend-live"
