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

## [4072](https://github.com/ubugeeei-prod/lyren/issues/4072) · Window validation

[window.lyr](window.lyr) emits a five-block graph and the proposed replacement
of `x + 3 < n` by 1. Remove each required true edge in turn and search for a
path to the use. In G both tests dominate. M branches on a flag instead of
`3 < n`. In J the flag can bypass that test and join the other path.
Separately, over all byte pairs, `x < n - 3` admits 759 counterexamples to
the replacement without the guard and zero with it.

The actual 32-bit `ranges` output must match the proposed graph in G and
the input in M and J. Verify all nine modules. Compare eight executions
per graph, including wrap boundaries. At `x = n = 0` and flag 1, both bad
proposals change 0 to 1. An inconclusive run stops the experiment.
The byte sweep alone cannot establish a theorem for 32 bits.
