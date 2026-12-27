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

## [4073](https://github.com/ubugeeei-prod/lyren/issues/4073) · Mutation of a library law

Keep the actual `remainder_below` implementation and proof from
[numbers.lyr](../../lyren/std/proof/numbers.lyr). Change only its statement.
The checker refuses `r + 1 < k` (E38) and the ill-typed partial application
(E37). Three variants survive. [remainders.lyr](remainders.lyr) compares
allowed triples (dividend, divisor, proposed remainder) with `r < k`.
This tests the bound alone, independent of the division equation.

- `r ≤ k` admits (0, 1, 1).
- `r + 1 ≤ k` is equivalent. The dependent checker checks both implications.
- `r < k + quotient n 8` stays unresolved over n from 0 to 7, k from 1
  to 8 and r from 0 to 8. Including n = 8 exposes (8, 1, 1).
  Absence of a bounded witness alone cannot establish equivalence.

## [4074](https://github.com/ubugeeei-prod/lyren/issues/4074) · Timing of corrective feedback

[phases.lyr](phases.lyr) tests involutions on all eight bit triples against
an independent reversal table. Each of four proposals gets eight checks
and eight replays. Store the output and both verdicts before responding.
Each witness line gives candidate, input and observed output. A failure
of involution or a replay mismatch stops the run.

The discovery stream is identity (0), swap the first two bits (1), swap
the last two (2). Correction spends a slot trying the outer swap (3).
Immediate feedback produces 0313 and ten distinct witnesses. Deferring
correction to the last slot produces 0123 and sixteen, including the
same ten. Both finish with zero misses. The difference comes from
spending fewer slots repeating a known repair. This scheduling example
says nothing about the success rate of a learned repair strategy.

## [4075](https://github.com/ubugeeei-prod/lyren/issues/4075) · Reuse a checked rotation

[rotation.lyr](rotation.lyr) proves the one-place rotation of a triple.
Save that checked prefix and a separate open goal for two places.
[turns.lyr](turns.lyr) emits the same composition of one or two turns in
both dialects. One turn fails E38. Backtrack to two turns and apply the
saved lemma to the shifted arguments. Both strategies make one retry
within four dependent checker invocations. Resuming takes three calls,
starting over takes four. Only one standalone prefix check is saved.
The kernel still checks the entire final file with no open goals.

[split.lyr](split.lyr) compares the executable and `vector.rotate 2`
independently against [chapter 46](../../lyren/.x/spec/46-library-laws.md#items-in-place).
On the eight bit triples and (2, 5, 7), the first program misses seven,
the second misses none. The evaluator and native run agree. The proof
covers the pure triple model, with execution tests for the correspondence
between the two dialects and the library.
