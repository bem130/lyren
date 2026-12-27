# Proof experiments

From the root on Apple silicon or Linux x86-64 run `./x boot`, then
`bash tests/experiments/run.sh`. Pass issue numbers to select experiments.
The runner leaves evidence in a new directory under `.work`. It changes
no compiler policy or library implementation.

## [4071](https://github.com/ubugeeei-prod/lyren/issues/4071) · Search contracts

[search.lyr](search.lyr) compares the first match from `vector.search`
with a backwards scan. Counts of each key give the independent range
of matches and the gap. Over the 35 sorted rows of length 0 to 4 on
0, 1 and 2, each queried for all three keys, both pass the weaker law.
The backwards scan violates the [first-match law](../../lyren/.x/spec/46-library-laws.md#items-in-place)
30 times. The first witness is key 0 in [0, 0], with indices 0 and 1.
The evaluator and native run must agree on every line.

When two records compare equal, exchanging their tags is legal for
`sort_unstable` and violates stability for `sort`. The same distinction
is useful for `dedup` (keep the first tag of a run) and `retain`
(preserve the order of the selected items). Those two extensions are
not part of the sweep.
