#!/data/data/com.termux/files/usr/bin/bash
set -eu
cd "$(dirname "$0")/.."
[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo 'Local edits prevent updating Mahrukh.' >&2; exit 1; }
[ "$(git branch --show-current)" = main ] || { echo 'Mahrukh is on a different branch.' >&2; exit 1; }
git fetch --quiet origin main
git merge --ff-only FETCH_HEAD
exec bash termux/install-mahrukh.sh
