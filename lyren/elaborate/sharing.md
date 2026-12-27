# Shared owners at a task boundary

The [checker](sharing.lyr) recognizes `rc t`, `arc t`, `mutex t`, `rw_lock t`,
`guard t` and `read_guard t` as types of one argument. Each handle moves, even
when `t` copies. A declaration or import that gives the name another meaning
still wins. See [chapter 21](../.x/spec/21-resources.md#sharing-and-asynchronous-work).

## Strong and weak handles

`rc.new x` and `arc.new x` take ownership of `x` and request one slot from the
current provider. Their row includes `alloc, fail oom`. A failed request
drops the input. The [other three operations](counted_words.lyr) borrow
one handle, change its count state and may fail with `out_of_range`.

| Operation | Input | Result |
| --- | --- | --- |
| `clone` | Strong or weak | A new handle of the same family and strength |
| `downgrade` | Strong | Weak |
| `upgrade` | Weak | `some` with a fresh strong handle, or `none` |

The checker infers the weak type. Both kinds move and carry the storage
region of the same control block. Both obey the family's transfer rule.
The checker refuses an escape from a temporary arena even for a weak
handle. Construction requires a payload free of loans and linear duties.

The [evaluator](../interpret/counts.lyr) clears the payload and drops it
when the strong count reaches zero. It releases the slot when both counts
are zero. In [MEM.SHARE.054](../.x/tests/ownership/sharing/counts.lyr),
`close` drops the last strong handle and destroys `token`. The weak handle
outlives that call. Its release in `main` destroys the `rc` block. The trace
reads `drops close,main destroys token,rc`.

The evaluator schedules one worker. An upgrade cannot suspend between the
zero test and the increment. The [fork and cancellation
cases](../.x/tests/ownership/sharing/counts.lyr) exercise ownership at task
boundaries. They do not test simultaneous access on different processors.

## Transfer

`fork` may move the work to another worker. A local future may retain an `rc`.
Forking that same future is an ownership error, including when the future has
a name. A task's result has to cross back too. The [walk](crossing.lyr) looks
through records, products, payloads, loans and captures. It asks separately
whether a worker can take a value (send) or share it (sync).

| Type | Take | Share |
| --- | --- | --- |
| `rc t`, `guard t`, `read_guard t` | Never | Never |
| `arc t` | send and sync of `t` | send and sync of `t` |
| `mutex t` | send of `t` | send of `t` |
| `rw_lock t` | send of `t` | send and sync of `t` |

For example, a mutex grants exclusive access, so an `arc (mutex (cell u32))`
can cross. An `arc (rw_lock (cell u32))` could let two readers change the
same cell and stays local. In a function that sends an `arc (mutex a)` the
caller must establish send of `a`. Substituting `cell u32` works and `rc u32`
fails.

## Suspension

An effect that may suspend checks the live bindings of the current body.
Dropping a guard in only one arm leaves it live on the other path.
Moving it to another name keeps it live too. A loan of the guard also
requires the guard to survive until the last use of that loan.
In `both g later.await` the first argument has moved out of `g`, but the
callee has yet to take it. The [pending counts](duties.lyr) keep that guard
until the call, as they do for earlier components of a product. Only the
linear count matters on failure. Capturing an owned guard in a function
or future remains unsupported.

## Checking the boundary

Run `lyr check --dialect full` on the source of a [worker
case](../.x/tests/ownership/sharing/workers.lyr) or a [transfer
case](../.x/tests/ownership/sharing/transfers.lyr). MEM.SHARE.040 fails
at the await in the second argument. MEM.SHARE.045 moves a reader guard,
drops it and can wait. These cases start with typed parameters. They make
no execution claim.

## Not yet

The native generator still needs counted owners, including an atomic
decision between an `arc` upgrade and final release. Borrowed payload
views and invoking a user-declared destructor inside a counted payload
remain unsupported. [Mutexes](mutexes.md) support try_lock and whole-value
writes in the evaluator. Reader-writer lock acquisition and recovery
remain open.
