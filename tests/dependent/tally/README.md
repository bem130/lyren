# Four counts kept through edits

A report puts each rule in one of four classes: both, one, model or none.
These proofs show when a cached report can follow a changed witness without
counting every rule again. They continue the
[incremental example](../../../lyren/compiler/examples/dependent/incremental.lyr),
which keeps a single count.

| File | Conclusion |
| --- | --- |
| [counts.lyr](counts.lyr) | Moving one rule to another class updates all four counts correctly |
| [partition.lyr](partition.lyr) | The counts still add up to the number of rules |
| [bounds.lyr](bounds.lyr) | Adding to the report before subtracting never goes below zero, and stays within 1,000 for fewer than 1,000 rules |
| [edit.lyr](edit.lyr) | Adding or removing one witness updates its rule and the report |
| [example.lyr](example.lyr) | One rule loses its compiler witness and gets it back |
| [keys.lyr](keys.lyr) | An edit keeps the identity and order of all witnesses |
| [order.lyr](order.lyr) | Two edits of one rule commute if the second starts from the result of the first |
| [batch.lyr](batch.lyr) | Two edits can also be combined first, with the rule classified once |

The second edit has to start from the result of the first. Take a rule with one
accepting compiler witness and one literal. Removing both leaves it without
evidence. If each removal is classified against the original rule, neither
change reaches the class none.
The four counts still add up to six, so checking the sum misses the error.
[batch.lyr](batch.lyr) states both results.

The checker reads one unit, so the [native test](../../compiler/evidence/library.lyr)
joins the files each conclusion needs. It then appends a file from
[reject](reject/) and requires the error at the last line of that false claim.

All counts are natural numbers and the old report is assumed correct. The
proofs do not cover reading a ledger, machine integers or concurrent access.
