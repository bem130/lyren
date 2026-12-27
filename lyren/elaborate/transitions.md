# Transitions

A [refinement](refinements.md) says which values a type has. A second condition says which
value may follow another one in the same place. So the type of a place can be a state
machine, and the checker refuses a write that takes a step the machine does not have:

```lyren
let phase := refine u32 (| s -> s < 4) (| old new -> (new = old) ∨ (new = old + 1))

let machine := (now : phase, count : u32)

let start : mut machine -> () / state :=
  | m -> match m.now with
    | 0 -> (m.now := 1;)
    | _ -> ()
```

With `2` in the place of `1` the write is `rejected type`. Without the `match` it is
`unsupported expression`, since a phase of 3 may be there and nothing proves the step.
Nothing tests either condition when the program runs. The place needs no thread beside it. A local, an input `mut t`, a
field, an [atomic cell](atomics.md) and the contents of a [mutex](mutexes.md) follow the
same rule.

[Chapter 9](../.x/spec/09-types.md#propositions-and-equality) asks to track the state before
and behind a change separately. It does not give the words for it. The second clause and
the rules here are a proposal for that.

## Owned states need none of this

A state that one owner hands on fits a type for each state. `linear` makes sure that each
value is used once and that the last state is reached:

```lyren
let opened := new u32

let closed := new u32

let close : linear opened -> linear closed
```

Then a skipped step, a second step from one state and a missing end are type errors. Use a
transition where the state stays in a place that is written: behind a loan, in a record or
shared by threads.

## Rules

A value enters the type by the first condition alone, also as the first value of a place. A
write needs a proof of both. A write of the value that is there already is a step too, so
the relation has to allow `new = old` if the program does it.

| Write | What the second condition has to hold for |
| --- | --- |
| `atomic.compare_exchange c e d` and its weak form | the step from `e` to `d` |
| `atomic.store`, `atomic.swap`, `atomic.fetch_add` and the other updates | the step from each number that meets the first condition |
| `mutex.write g e` | the step from what `g` was last known to hold |
| `x := e`, `x.y := e` | the step from what the place was last known to hold |
| `xs[i] := e`, `x.y.z := e` | the step from each value of the type |

Another thread can write an atomic cell between any two operations. So only a comparison
knows the number that it replaces.

[current.lyr](current.lyr) keeps what is known of one place, the last one that was read or
written. A read is an operand, the subject of a `match` or the value of a `let`. What is
known ends

- where another function gets the place or a loan of what holds it,
- where a function value is used, since it may have captured the place,
- behind arms of which one wrote,
- at the start and the end of a function, and around parts that may run later or in an
  order that nobody states.

Then the step is asked for each value of the type, until the program reads the place again.

## What could write past the condition

These operations put a value in a place and ask for no step, so they take no such type:

- `mem.swap`, `mem.replace` and the operations of `cell`.
- A write of a whole record or product that holds one. Write the field.
- A type parameter, as in `put : mut a -> a -> ()`. One that its function only hands on may
  stand for such a type, see [forwarding.lyr](forwarding.lyr).
- The payload of a declared sum, and the field of a record with type parameters that
  states such a type.

A `mut phase` is no `mut u32`, and neither is it a loan of another refinement.

[stepped.lyr](stepped.lyr) asks for the proofs and refuses the rest.

## What this does not say

- That a state is ever reached. The conditions speak of single writes. Nothing says that a
  loop ends or that a waiting thread goes on.
- What relates two places. Put them in one product behind a mutex, as `ledger` in
  [mutexes](mutexes.md).

## Not yet

- States that are the constructors of a declared sum. Give numbers names, as
  `let idle : u32 := 0`. A constant that is written `u32 0` is not read by the prover.
- The value that a local starts with. Read the local before the first write.
- A name that a pattern gives to a place behind a loan, as `| n when n < 3 -> (s := n + 1;)`
  for `s : mut phase`. Write `match s < 3 with | true -> (s := s + 1;)`.
- A write in a function value to a place that it captured.
- A phase that `rc` or `arc` holds itself. `arc (mutex phase)` and `arc (atomic phase)`
  follow the rules above.
- A step that the prover does not find, such as `1` behind the guard `s < 1`. Match on `0`.
