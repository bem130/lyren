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

compile() {
  "$tools/c0_wide" < "$d/$1.source" > "$d/$1.b0" || {
    head -c 120 "$d/$1.b0" >&2
    return 1
  }
  case "$(uname -sm)" in
    "Darwin arm64")
      "$tools/darwin_arm64" < "$d/$1.b0" > "$d/$1.o"
      cc "$d/$1.o" -o "$d/$1" ;;
    "Linux x86_64")
      "$tools/lower" < "$d/$1.b0" > "$d/$1"
      chmod 700 "$d/$1" ;;
    *) echo 'Requires Darwin arm64 or Linux x86_64' >&2; exit 2 ;;
  esac
}

build() {
  if [[ ! -x "$d/$1" ]]; then
    bash .x/join.sh --tools "$tools" "${2:-$x/$1.lyr}" > "$d/$1.source"
    compile "$1"
  fi
}

outcomes() {
  local args result
  for args in '0 0 1' '0 0 0' '0 2 1' '0 3 1' '0 4 1' '1 4 0' \
              '4294967291 4294967295 0' '4294967295 1 1'; do
    result=$({ echo "1000 f $args"; cat "$1"; } | "$d/evaluate")
    case "$result" in
      'return '[012]) echo "$args $result" ;;
      inconclusive*|exhausted*) echo "$args $result" >&2; return 2 ;;
      *) echo "Unexpected outcome $result" >&2; return 1 ;;
    esac
  done
}

window() {
  build window
  build verify coda/graph/check_main.lyr
  build evaluate coda/graph/run_main.lyr
  local g f wanted why module
  for g in G M J; do
    f="$d/$g"
    printf %s "${g}I" | "$d/window" > "$f.in"
    printf %s "${g}P" | "$d/window" > "$f.proposal"
    { echo 'write ranges'; cat "$f.in"; } | "$tools/optimize" > "$f.out"
    for module in "$f.in" "$f.out" "$f.proposal"; do
      "$d/verify" < "$module"
      outcomes "$module" > "$module.runs"
    done
    diff -u "$f.in.runs" "$f.out.runs"
    if [[ $g == G ]]; then
      wanted="$f.proposal"
      why='both dominate'
    else
      wanted="$f.in"
      why='missing edge'
      grep -Fxq '0 0 1 return 0' "$f.in.runs"
      grep -Fxq '0 0 1 return 1' "$f.proposal.runs"
    fi
    printf %s "${g}V" | "$d/window" |
      grep -Fx "without lower bound: 759, with bound: 0, $why"
    tr -d '[:space:]' < "$wanted" > "$f.expected"
    tr -d '[:space:]' < "$f.out" > "$f.actual"
    cmp "$f.expected" "$f.actual"
  done
}

if [[ $# == 0 ]]; then set -- {4071..4072}; fi
for issue in "$@"; do
  echo "Running #$issue"
  case "$issue" in
    4071) search ;;
    4072) window ;;
    *) echo "Unknown experiment $issue" >&2; exit 2 ;;
  esac
  echo "PASS #$issue"
done
