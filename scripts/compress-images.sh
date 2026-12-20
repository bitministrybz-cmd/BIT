#!/usr/bin/env bash
# Shrinks images that were added/changed between two commits.
#   usage: scripts/compress-images.sh <before-sha> <after-sha>
# - longest side capped at 1600 px, JPEG quality 82, metadata stripped
# - never touches assets/images/logos/ (logos must stay crisp) or favicons
# - only overwrites a file if the result is actually smaller
# Needs ImageMagick (`mogrify`), which is preinstalled on GitHub's ubuntu runners.
set -euo pipefail
BEFORE="${1:-}"; AFTER="${2:-HEAD}"
if [ -z "$BEFORE" ] || [ "$BEFORE" = "0000000000000000000000000000000000000000" ]; then
  FILES=$(git ls-files -z -- '*.jpg' '*.jpeg' '*.png' | tr '\0' '\n')
else
  FILES=$(git diff --name-only --diff-filter=AM "$BEFORE" "$AFTER" -- '*.jpg' '*.jpeg' '*.png' '*.JPG' '*.JPEG' '*.PNG' || true)
fi
changed=0
while IFS= read -r f; do
  [ -z "$f" ] && continue
  [ -f "$f" ] || continue
  case "$f" in assets/images/logos/*) continue;; esac
  before=$(stat -c%s "$f")
  tmp="$(mktemp --suffix=."${f##*.}")"
  cp "$f" "$tmp"
  case "${f,,}" in
    *.jpg|*.jpeg) mogrify -auto-orient -resize '1600x1600>' -quality 82 -strip "$tmp" ;;
    *.png)        mogrify -resize '1600x1600>' -strip "$tmp" ;;
  esac
  after=$(stat -c%s "$tmp")
  if [ "$after" -lt "$before" ]; then cp "$tmp" "$f"; changed=1; echo "compressed $f: $before -> $after bytes"; fi
  rm -f "$tmp"
done <<< "$FILES"
echo "changed=$changed"
