# Programs of atomic cells

The [value programs](values.md) of the [operations on an atomic
cell](../../../lyren/elaborate/atomics.md#operations) and of a `cell` that holds a number of
two words, as an atomic one may.

| Program | Shows | Observed |
| --- | --- | --- |
| atomic_cell | A local atomic cell and a load. | `value 7` |
| atomic_input | An input that borrows an atomic cell. | `value 1` |
| atomic_fence | A fence without a signature around it. | `value 1` |
| atomic_updates | A sum wraps an `i8`, `fetch_min` and `fetch_max` read the sign, and updates carry between the halves of a `u64`. | `value ((127, -128, -128, 5, 6), (4294967295, 4294967296, 8589934592, 8589934593, 18446744073709551615))` |
| atomic_compared | A comparison that writes, one that fails and one on a cell made for the call. | `value ((true, 1), (false, 4294967296), (true, 4294967296), 9)` |
| atomic_failure | Operands that fail leave the cell as it was and drop one made for the call. | `r!1 r!2`, then `value 7` |
| atomic_reuse | 70,000 cells of 64 bits. | `value 300647710720001` |
| cell_halves | Cells of numbers of 64 bits, one of them made for a call. | `value (1, 4294967297, 5, 8589934594)` |

The checker accepts all of them, and their runs give the same values. The requests of
atomic_failure come from the rules.
[atomic_tasks](../program/atomic_tasks.lyr) has tasks that operate on one cell beside a
scope of four workers.
