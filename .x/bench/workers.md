# Workers through Coda

The machine of the [boots on Linux](performance.md), with four processors. `lyr build` gives
a program with [other workers](../../lyren/generate/turns.md#tasks-on-other-workers) to the
[passes of Coda](../../lyren/generate/program.md#through-coda), where it called the process
linker. The [workers](../../coda/arch/x64/README.md#workers) themselves cost the same on both
ways. What they compute gets faster, as in any other program of Coda.

Times are the median of 21 runs in milliseconds, 11 for the first two and 31 for the lines and
the server, which has 32 MiB. Both programs of a row took turns, and the times include the
start of the process.

| Program | Before | After | Factor | Bytes before | After |
| --- | ---: | ---: | ---: | ---: | ---: |
| Four loops of 60 million rounds on `u32`, three of them on workers | 427.8 | 153.2 | 2.79 | 244,035 | 61,360 |
| 2,000 tasks that add 1, two at a time on workers | 594.7 | 558.7 | 1.06 | 242,307 | 60,976 |
| [primes](../../tests/compiler/workers/primes.lyr) `4 60`, 60 parts on four workers | 135.5 | 28.1 | 4.83 | 31,939 | 7,804 |
| `primes 1 6`, six parts on one worker | 44.7 | 9.2 | 4.85 | 31,939 | 7,804 |
| [long](../../tests/next/channel/long.lyr), texts over a line between workers | 22.8 | 9.5 | 2.41 | 399,107 | 94,192 |
| [owner](../../tests/next/channel/owner.lyr), a table that one worker keeps | 2.9 | 2.8 | 1.02 | 437,123 | 105,104 |
| [crew](../../tests/next/tcp/crew.lyr), a server on several workers and its callers | 36.6 | 14.0 | 2.62 | 357,379 | 90,512 |

The second row is the price of a worker, 0.28 ms with 15 MiB of memory. Most of that is the
look at each page for one that is not zero. So a task has to compute more than that before a
worker pays.

The same tools built the programs of both columns but for the lifter. Each pair gave the same
output in all runs.
