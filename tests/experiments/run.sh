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

reject_proof() {
  local status=0
  "$lyr" check --dependent "$1" > "$1.log" 2>&1 || status=$?
  test "$status" = 1
  grep -Fq "error[$2]" "$1.log"
}

mutate() {
  local src=lyren/std/proof/numbers.lyr
  # Keep the prefix up through the proof of remainder_below.
  sed '/^let quotient_most /,$d' "$src" > "$d/original.lyr"
  grep -q '^let remainder_below .*remainder n k < k := opaque' "$d/original.lyr"
  "$lyr" check --dependent "$d/original.lyr"
  local law statement
  for law in stronger weaker successor quotient ill; do
    case $law in
      stronger) statement='remainder n k + 1 < k' ;;
      weaker) statement='remainder n k ≤ k' ;;
      successor) statement='remainder n k + 1 ≤ k' ;;
      quotient) statement='remainder n k < k + quotient n 8' ;;
      ill) statement='remainder n < k' ;;
    esac
    sed "/^let remainder_below /s/remainder n k < k/$statement/" \
      "$d/original.lyr" > "$d/$law.lyr"
    case $law in
      stronger) reject_proof "$d/$law.lyr" E38 ;;
      ill) reject_proof "$d/$law.lyr" E37 ;;
      *) "$lyr" check --dependent "$d/$law.lyr" ;;
    esac
  done
  cat > "$d/equivalent.lyr" <<'LAW'
let forward := | (r k : nat) (h : r < k) : r + 1 ≤ k -> h

let backward := | (r k : nat) (h : r + 1 ≤ k) : r < k -> h
LAW
  "$lyr" check --dependent "$d/equivalent.lyr"
  build remainders
  "$d/remainders" > "$d/witnesses-4073"
  diff -u - "$d/witnesses-4073" <<'EXPECTED'
weaker 0 1 1
successor no witness
quotient no witness
extended 8 1 1
EXPECTED
  cat "$d/witnesses-4073"
}

phases() {
  build phases
  local mode count schedule
  for mode in I D; do
    printf %s "$mode" | "$d/phases" > "$d/$mode.trace"
    grep '^w ' "$d/$mode.trace" | sort -u > "$d/$mode.witnesses"
    count=$(wc -l < "$d/$mode.witnesses")
    schedule=$(awk '/^candidate / {printf "%s", $2}' "$d/$mode.trace")
    if [[ $mode == I ]]; then
      test "$count" -eq 10 && test "$schedule" = 0313 || return 1
    else
      test "$count" -eq 16 && test "$schedule" = 0123 || return 1
    fi
    tail -1 "$d/$mode.trace" | grep -Fxq repaired
    echo "$mode $schedule $((count)) distinct witnesses, repaired"
  done
  head -10 "$d/D.witnesses" > "$d/common"
  cmp "$d/I.witnesses" "$d/common"
}

rotation() {
  build turns
  local mode n f steps
  for mode in resume restart; do
    f="$d/$mode"
    steps=0
    for n in 1 2; do
      if [[ $n == 1 || $mode == restart ]]; then
        cp "$x/rotation.lyr" "$f.prefix.lyr"
        "$lyr" check --dependent "$f.prefix.lyr"
        steps=$((steps+1))
        cat > "$f.goal" <<'GOAL'

let meaning :=
  | (a : type 0) (x y z : a) :
    candidate a (x, (y, z)) = (z, (x, y)) -> first a y z x
GOAL
      fi
      {
        cat "$f.prefix.lyr"
        printf %s "$n"P | "$d/turns"
        cat "$f.goal"
      } > "$f.$n.lyr"
      steps=$((steps+1))
      test "$steps" -le 4
      if [[ $n == 1 ]]; then
        reject_proof "$f.$n.lyr" E38
      else
        "$lyr" check --dependent "$f.$n.lyr"
      fi
    done
    case $mode in
      resume) test "$steps" = 3 ;;
      restart) test "$steps" = 4 ;;
    esac
    echo "$mode $steps checks, one retry"
  done
  for n in 1 2; do
    cmp "$d/resume.$n.lyr" "$d/restart.$n.lyr"
    {
      echo 'let env.std.vector'
      echo 'let once :='
      echo '  | ((x, (y, z)) : (u32, (u32, u32))) -> (y, (z, x))'
      printf %s "$n"E | "$d/turns"
      cat "$x/split.lyr"
    } > "$d/program.$n.lyr"
    both "$d/program.$n.lyr" "$d/rows.$n"
    grep -Fxq 'value ()' "$d/rows.$n"
    if [[ $n == 1 ]]; then
      test "$(grep -cx match "$d/rows.$n")" = 2
      test "$(grep -cx mismatch "$d/rows.$n")" = 7
    else
      test "$(grep -cx match "$d/rows.$n")" = 9
    fi
  done
}

# The documented boundary predates changes to normalization and sharing.
historical() {
  local rev=17dec0c9f8cdab6e510b95613935fe622d1ebdf8b7a3b407d5603c1b5661c720
  if ! git cat-file -e "$rev^{commit}" 2>/dev/null; then
    echo "SKIP historical comparison, missing $rev"
    return
  fi
  mkdir -p "$d/history"
  git archive "$rev" .x/join.sh .config.lyr lyren/compiler/dependent \
    lyren/compiler/steps.lyr lyren/std | tar -xf - -C "$d/history"
  # Translate the old spelling of the visibility marker for today's C0.
  (cd "$d/history" && bash .x/join.sh lyren/compiler/dependent/solver/main.lyr) |
    sed 's/{public}/{pub}/g' > "$d/legacy.source"
  compile legacy
}

boundary() {
  build facts
  build pair lyren/audit/tests/pair.lyr
  build adapter lyren/compiler/dependent/solver/main.lyr
  historical
  local mode f verdict
  for mode in 13DT 14DT 16DT 16ST 16SF; do
    f="$d/$mode"
    printf %s "$mode" | "$d/facts" > "$f.bin"
    { printf '\0\0\0\0'; cat "$f.bin"; } > "$f.input"
    "$d/pair" < "$f.bin" > "$f.pair"
    "$d/adapter" < "$f.input" > "$f.kernel"
    if [[ $mode == 16SF ]]; then
      grep -Fxq '51' "$f.pair"
      grep -Eq '^0 E37@[0-9]+$' "$f.kernel"
    else
      grep -Fxq '00' "$f.pair"
      grep -Fxq '0 K' "$f.kernel"
    fi
    echo "$mode $(cat "$f.pair") $(cat "$f.kernel")"
    if [[ -x $d/legacy ]]; then
      "$d/legacy" < "$f.input" > "$f.old"
      case $mode in
        13DT|16ST) verdict=K ;;
        16SF) verdict='E37@[0-9]+' ;;
        *) verdict='E39@[0-9]+' ;;
      esac
      grep -Eq "^0 $verdict$" "$f.old"
      echo "old $mode $(cat "$f.old")"
    fi
  done
}

costs() {
  boundary
  build terms
  : > "$d/E"
  cat > "$d/S" <<'SHARED'
let double := opaque
  | (x n : nat) (h : n * x ≤ n) : (2 * n) * x ≤ 2 * n -> h + h

SHARED
  sed '/^\/\/ An order holds/,$d; s/ := opaque/ :=/' \
    lyren/std/proof/numbers.lyr > "$d/R"
  cat "$x/reflect.lyr" >> "$d/R"
  local n k mode f why
  for mode in E S R; do
    for n in 8 16 32; do
      for k in "$n" "$((n-1))"; do
        f="$d/$mode-$n-$k"
        printf '%02d%02d%s' "$n" "$k" "$mode" | "$d/terms" > "$f.body"
        {
          cat "$d/$mode"
          echo
          echo "let proof := | (x : nat) (h : x ≤ 1) : $n * x ≤ $k ->"
          printf '  %s\n' "$(cat "$f.body")"
        } > "$f.lyr"
        why=K
        if [[ $mode == R && $n -gt 8 ]]; then
          why=E39
        elif [[ $k != "$n" ]]; then
          if [[ $mode == R ]]; then why=E37; else why=E38; fi
        fi
        if [[ $why == K ]]; then
          "$lyr" check --dependent "$f.lyr"
        else
          reject_proof "$f.lyr" "$why"
        fi
        echo "$mode $n $k $why $(wc -c < "$f.body") $(wc -c < "$f.lyr")"
      done
    done
  done
}

reuse() {
  build reuse
  "$d/reuse" > "$d/matrix"
  diff -u - "$d/matrix" <<'EXPECTED'
unknown
subject miss
observation miss
++++++
++++++
..+..+
...+.+
..+.++
.....+
reuse 100 / 1152
EXPECTED
  cat "$d/matrix"
}

rules() {
  local src="$x/rules.lyr" row want
  "$lyr" check --dependent "$src"
  sed 's/right 1 1 refl/right 1 2 refl/' "$src" > "$d/key.lyr"
  sed 's/right 1 = 2/right 1 = 3/' "$src" > "$d/form.lyr"
  sed 's/+ y ≤ 3/+ y ≤ 2/' "$src" > "$d/bound.lyr"
  sed 's/2 1 h k/2 0 h k/' "$src" > "$d/weight.lyr"
  reject_proof "$d/key.lyr" E37
  reject_proof "$d/form.lyr" E38
  reject_proof "$d/bound.lyr" E38
  reject_proof "$d/weight.lyr" E38
  build facts
  build pair lyren/audit/tests/pair.lyr
  for row in A12 A22 A13 W131 W020 W121 W130; do
    case $row in
      A12|W131|W020) want=00 ;;
      A22|A13) want=41 ;;
      W121|W130) want=51 ;;
    esac
    printf %s "$row" | "$d/facts" > "$d/$row.bin"
    "$d/pair" < "$d/$row.bin" > "$d/$row.pair"
    test "$(cat "$d/$row.pair")" = "$want"
    echo "$row $want"
  done
}

tags() {
  local call
  # Split the same input range into batches within the evaluator step limit.
  for call in 'short ()' 'rows 5 81 0' 'rows 5 162 81' 'rows 5 243 162' \
              'rows 12 4 0' 'rows 13 4 0' 'rows 19 4 0' 'rows 20 4 0' \
              'rows 21 4 0' 'rows 39 4 0' 'rows 40 4 0' 'rows 41 4 0'; do
    sed "s/-> all_rows ()/-> $call/" "$x/tags.lyr" > "$d/batch.lyr"
    "$lyr" exec --dialect full "$d/batch.lyr" > "$d/batch"
    tail -1 "$d/batch" | grep -Fxq 'value ()'
    sed '$d' "$d/batch"
  done > "$d/tags"
  "$lyr" exec --dialect full --native "$x/tags.lyr" > "$d/tags.native"
  { cat "$d/tags"; echo 'value ()'; } | diff -u - "$d/tags.native"
  # Count mismatches seen only by the tags, then ones already visible by key.
  # The unstable sort may legitimately return any permutation within ties.
  awk '
    NF != 6 || $3 !~ /^(same|tag)$/ || $4 !~ /^(same|tie)$/ ||
    $5 !~ /^(same|tag)$/ || $6 !~ /^(same|tag|key)$/ {exit 1}
    {
      group = $1 < 6 ? 0 : 1
      count[group]++
      sort[group] += $3 == "tag"
      dedup[group] += $5 == "tag"
      retain[group] += $6 == "tag"
      keys[group] += $6 == "key"
    }
    END {
      for (g = 0; g <= 1; g++)
        print count[g], sort[g], dedup[g], retain[g], keys[g]
    }
  ' "$d/tags" > "$d/counts"
  diff -u - "$d/counts" <<'COUNTS'
364 348 270 132 196
32 32 16 27 5
COUNTS
  grep -E '^2 0 tag (same|tie) tag tag$' "$d/tags"
  echo 'inputs, extra sort, extra dedup, extra retain, retain by key'
  cat "$d/counts"
  awk '$4 == "tie" {n++} END {print n+0, "legal changes of tie order"}' "$d/tags"
}

if [[ $# == 0 ]]; then set -- {4071..4078}; fi
for issue in "$@"; do
  echo "Running #$issue"
  case "$issue" in
    4071) search ;;
    4072) window ;;
    4073) mutate ;;
    4074) phases ;;
    4075) rotation ;;
    4076) costs ;;
    4077) reuse ;;
    4078) rules ;;
    tags) tags ;;
    *) echo "Unknown experiment $issue" >&2; exit 2 ;;
  esac
  echo "PASS #$issue"
done
