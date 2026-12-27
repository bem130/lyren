#!/usr/bin/env bash
# Run at the repository root after ./x boot. Each experiment has its own inputs.
set -euo pipefail
lyr=$(cat .work/boot-path)
tools=$(dirname "$lyr")/workspace-tools
x=tests/experiments
d=$(mktemp -d .work/experiments.XXXXXXXX)
echo "Evidence in $d"

both() {
  "$lyr" exec --dialect full "$1" > "$2"
  "$lyr" exec --dialect full --native "$1" > "$2.native"
  diff -u "$2" "$2.native"
}

search() {
  both "$x/search.lyr" "$d/search"
  grep '^weak ' "$d/search" > "$d/witnesses"
  test "$(grep -cx same "$d/search")" = 75
  test "$(wc -l < "$d/witnesses" | tr -d ' ')" = 30
  test "$(wc -l < "$d/search" | tr -d ' ')" = 106
  head -1 "$d/witnesses" | grep -Fx 'weak 00 0 found 0 found 1'
  grep -Fx 'value (true, true, true, false)' "$d/search"
}

if [[ $# == 0 ]]; then set -- {4071..4071}; fi
for issue in "$@"; do
  echo "Running #$issue"
  case "$issue" in
    4071) search ;;
    *) echo "Unknown experiment $issue" >&2; exit 2 ;;
  esac
  echo "PASS #$issue"
done
