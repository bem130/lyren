# Rules of mutexes

What the [checker](README.md) asks of `mutex a` and its guards, after
[chapter 21](../.x/spec/21-resources.md#counted-owners-and-synchronization).
[MEM.SHARE](../.x/tests/ownership/sharing/guards.lyr) shows the rules.

```lyren
let ledger :=
  refine (u32, u32) (| (free, used) -> (free + used = 8) ∧ (free < 9) ∧ (used < 9))

let take : ref (mutex ledger) -> bool / state :=
  | m -> match mutex.try_lock m with
    | ok held -> (
      let g            := mut held;
      let (free, used) := mutex.get g;
      match free with
        | n when 0 < n -> (
          let _ := mutex.write g (n - 1, used + 1);
          true
        )
        | _            -> false
    )
    | err _   -> false
```

Whoever locks the mutex finds two numbers that make eight, and has to leave two that do.
With `used` in the place of `used + 1` the write is `rejected type`. Nothing tests the
condition when the program runs.

## Operations

| Operation | Type |
| --- | --- |
| `mutex.new` | `a -> mutex a` |
| `mutex.lock` | `ref {r} (mutex a) -> result (guard a) lock_error / async, state r` |
| `mutex.try_lock` | `ref {r} (mutex a) -> result (guard a) lock_error / state r` |
| `mutex.get` | `ref (guard a) -> a / state r` |
| `mutex.write` | `mut (guard a) -> a -> a / state r` |

`new` moves its argument into the mutex. `write` takes the next value and
returns the old one. The checker admits a cell or a strong or weak counted
handle as well as values that copy. Only `get` needs a copy. The mutex
drops the value it still holds when it ends. The [ownership cases](../.x/tests/ownership/sharing/mutexes.lyr)
check the order of both destructors and a weak upgrade after the last release.

`try_lock` gives `err _` immediately if the mutex is busy. `lock` can
wait for another worker to release it, so the caller needs `async` even
when the mutex is free. Both return `err _` on poison. The wait ends
before a successful result owns its guard.

Storage reachable through a replacement must live as long as the storage
the guard already reaches. The guard may end before the mutex. See the
[short arena](../../tests/soundness/effects/mutex_short_arena.lyr) and its
[twin](../../tests/soundness/effects/mutex_same_arena.lyr).

`drop g` ends a guard early. Otherwise the guard ends with its scope,
including on failure. A guard dropped by failure after a successful write
poisons the mutex. Failure while computing the first replacement leaves
the old value intact and the guard clean. An `attempt` that catches a failure
inside the guard's scope leaves that guard live.

## Conditions

The condition is the [refinement](refinements.md) in the type of the contents. `new` and
each `write` take a whole value, so each needs a proof, as an argument does. So the
condition holds at every moment, and a guard may end anywhere: early, at the end of a
scope or by a failure. An update of several steps computes in locals and writes once.

A second condition says which contents may [follow others](transitions.md) in a write.

A `ref (mutex ledger)` is no `ref (mutex (u32, u32))`, and neither are their guards, since
whoever has one could write any two numbers.

## Guards

- A guard has the loan of its mutex, so the mutex can neither end nor move before it.
  A [payload view](sharing.md#borrowing-the-payload) lends such a place.
  In `mutex.try_lock (arc.view x)` the guard keeps the loan of `x` until it
  ends. A temporary mutex made for the call has no such owner.
- It never copies. No write and no `mem.swap` replaces it.
- No task, future or function value captures one, no type parameter stands for one, and
  no declared record or sum holds one. Their types would not show it.
- No name has a guard or a loan of one where its function waits. A guard
  that [an earlier argument](sharing.md#suspension) holds also prevents
  a wait, including a call to `mutex.lock`. A new acquisition after
  `drop g` is allowed. For other suspensions the checker is conservative
  about unnamed results. Keep the guard in a helper and await in its caller.

A shared loan of a mutex goes to another task if its contents may.
The [native generator](../generate/counts.md#shared-mutexes) can share
plain words across workers. The evaluator runs on one thread.

## Not yet

- Parking a waiting task, operations on `rw_lock` and the import `env.std.mutex`.
- A loan of the contents, which chapter 21 calls read. `mutex.get` copies them.
- Other owners, linear duties and contents that hold a loan or a function.
- The alternatives of `lock_error`. A program can match `err _` alone.
- Recovery by `repair`. A failure after a write poisons the mutex, and every later
  acquisition gives an error.
- Static rejection of `try_lock` reentry. The run gives an error for it.
