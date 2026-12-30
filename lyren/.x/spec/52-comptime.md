# Evaluation at build time

[Contents](README.md) · [Stages](09-types.md#stages) ·
[Expansion](40-reflection.md#expansion-judgment) · [Plans](33-build.md#planning-and-execution)

A `comptime` parameter requests a **value**. Its caller can supply any
expression that the build can check, evaluate and keep at the parameter
type. In the full profile these two calls supply exactly the same `u32`
and have exactly the same build cost.

```lyren
let scale :=
  | (n : comptime u32) (x : u32) : u32 -> x * n

let run : u32 -> (u32, u32) :=
  | x -> (scale (2 + 3) x, scale (comptime (2 + 3)) x)
```

Each call builds 5 and leaves a multiplication by 5 in the program.
`comptime scale 5 x` asks for the product too. Reject it at `x`.
Replacing the first 5 by `u32 0 * x + 5` also fails. Inlining the only
caller of `run` or simplifying a product cannot change the judgment.

## Where the demand comes from

1. Resolve the [whole application](42-inference.md#inference-across-an-application)
   and associate arguments with parameters as usual. Type arguments in
   braces fill no value slot. Parentheses, a pipe and the order in which
   inference learned the types do not change which slots require values.
   Preserve that requirement in function types, including indirect calls.
   A coercion cannot hide it.
2. Check each requested argument at its expected type in the build
   environment. Apply this same rule to `comptime e` at the type of `e`.
   A demand on an already marked expression coalesces with the marker.
   Resolve names, overloads and evidence before evaluating their uses.
   Never execute a candidate to rank it or retry resolution after failure.
3. Supply every argument through the last `comptime` parameter in the
   application. Later arguments may wait. Thus `scale 5` can escape as a
   function of one ordinary input. It already has its multiplier.
4. Substitute the resulting value into dependent types and the body.
   Specialization can share code or retain the constant as ordinary data.
   It requires no runtime evaluator, lookup by value or test for constancy.
   Evaluate the remaining operands exactly once in their original strict
   order, even when the body ignores one or uses it twice.

A call `mix (note 7) (2 + 3) (note 8)` whose middle parameter is
`comptime` logs 7 then 8 at run time if `note` logs its argument.
Only the sum is requested. A `fail` in its computation belongs to the
build. A `fail` in `note` still belongs to the caller.

[Relevance](10-elaboration.md#inferred-erasure-and-explicit-zero) is
independent. A known multiplier can contribute bits to the program.
An erased argument cannot supply those bits even when its value is known.

## Available values

Start with literals, checked definitions at their permitted visibility,
known parameters of this specialization and inputs granted to this build.
Admit types and evidence at their ordinary levels and relevance. A
function needs executable code to run and every capture it actually
carries must be available at the required stage.

An immutable binding can carry a known value through names, projections
and patterns. Follow its checked initializer and the choices that select
the binding. A previously built result is available directly. For an
ordinary binding require a total pure initializer over available values
and a copyable result with no observable identity or release duty.
Evaluate such an initializer once on first demand in this computation.
For example, `let n := u32 2 + 3` supplies `scale n x`. A binding selected
by matching a runtime input supplies no such value, even if two arms
happen to agree. Never replay a runtime effect or transfer an owner out
of the program to recover a constant.

Check dependencies in the typed term before optimization. A read of a
runtime parameter, mutable place, captured loan or initialization result
unavailable at this stage fails at its use, even in an arm that will be
skipped. A later-stage name inside a [quotation](40-reflection.md#typed-quotations)
carries its resolved binding and usage obligations. Quoting `y` does
not read `y`. Check each splice computation at its own earlier stage.

Inside a requested computation, ordinary calls bind their own
arguments at that stage. They can use private mutable places. Calling a
function this way does not change how its separately declared body was
checked for other callers.

### When to evaluate

Check each definition, including the bodies of unused functions. A closed
demand in program code must succeed before the unit can be published,
even if `main` will never reach the site. A demand depending on an
enclosing static parameter is checked abstractly and evaluated for each
required concrete substitution. Do not enumerate hypothetical arguments.

An independent root is an outer demand at a resolved source occurrence
under its enclosing static substitution. A declared `let size := comptime e`
has one such demand. Reading the finished binding uses its value. Two
separate argument occurrences are separate demands even with equal text.
Check dependencies first. Reject a cycle through an unfinished binding,
type or generated definition. A recursive reference to an already
checked function does not by itself request an unfinished value.
Order independent diagnostics by stable
module and source order, then by the requesting sites.

Within one evaluation follow ordinary control flow. Check all branches,
but evaluate only the selected branch. An explicit marker in a skipped
arm of a build computation remains unevaluated. Put the match at run
time instead and the marker must succeed before the program runs,
even if the arm will never be selected. See [the skipped calls](../tests/effects/staging/known.lyr)
and [the unused function](../../../tests/compiler/execution/cases/stage_unreached.lyr).

A nested marker, a helper's call,
a new specialization needed by this computation or a generated child
continues on the same budget. Charge the work of instantiation as it is
requested, including recursive requests with different static arguments.
An implementation cannot gain fresh budgets by making synthetic roots.
Recursion in an executing function is subject to the work limit.

### Indices and proofs

Use the arithmetic of the checked expression, including its widths,
rounding and failure rules. Once an independent integer computation has
finished, its value can supply a numeral to a [closed index](42-inference.md#closed-indices).
With `let size := comptime (square 2)` and `square` on `u32`, `fin size`
admits 3 and rejects 4. Arithmetic *in* an index remains exact. Adding
`comptime` around index arithmetic does not introduce machine wrapping.

No evaluation trace is a proof. Keep the [proof boundary](10-elaboration.md#proof-boundary)
and [opacity](12-kernel.md#opaque-definitions). Executing an available
opaque function does not unfold it in conversion. A computation that
might diverge can finish on this input without becoming a total definition.

## Effects and private storage

Check the immediate effect row transitively, including implicit calls,
providers and cleanup. Check the row even when evaluation on the supplied
input would skip the effect. A function value or [quotation](40-reflection.md#typed-quotations)
can describe a later log entry. Preserve that latent effect and check
the captures. Invoking the logger during the build is forbidden.

| Immediate operation | Condition |
| --- | --- |
| Pure computation, including recursion with `diverge` | Must finish within the same work limit |
| `fail` | A build-local handler may recover. An unhandled failure stops the build |
| Mutation and `state r` | Every accessed place belongs to this evaluation |
| `alloc` and release | Use private storage. All loans and release duties must end inside the evaluation |
| External observation | Require the exact read capability granted by the build and record its dependency |
| Any other effect or unresolved requirement | Reject at the demand, identifying the offending use |

Substitute actual regions at a call. For a wider `state` row require a
checked body or an exported checked summary relating all access to
arguments, captures and fresh local regions. The row alone cannot establish
confinement. Apply this check through callbacks and destructors too.
A visible `log` or entropy requirement is inadmissible even for an empty
implementation. A runtime handler cannot discharge a build obligation.

```lyren
let five := comptime (
  let c := cell (u32 2);
  cell.set c (cell.get c + 3);
  cell.get c
)
```

The cell ends here. Passing it by loan to a helper that touches only its
region gives the same answer. A private arena, recursive constructor or
exact arithmetic can use storage under the same rule. Apply normal
ownership and cleanup on success and language failure. A declared bounded
provider can return its specified `oom`. Exhausting compiler memory is
an infrastructure failure and cannot choose a language branch.

Use the [planning rules](33-build.md#planning-and-execution) for input
grants, including ordered directory contents and negative lookups. A
declared seed and algorithm are data. Reject ambient time, entropy,
environment or file access, writes, network, scheduling and process
execution. Constructing a plan runs none of its tools. Reject foreign
execution, unsafe host access and `cpu.find` even behind a pure signature.
Apply the [target](35-abi.md) of the request independently of the host.

## What the program keeps

Check the complete result recursively at the boundary, including a
partial application's saved operands and every closure capture. Keep
typed immutable values with a repeatable representation. Preserve
constructor identity, exact digits, float bits, text bytes and code
identity. An embedded array needs no allocation on startup to read it
([R041](../tests/effects/staging/comptime.lyr)).

A closure can keep the number read from `c`. A closure that reads `c`
later still borrows it and fails the ordinary loan check. Returning the
cell itself fails the stage check even without an outstanding loan.
Reject hidden references to build storage, addresses, provider or task
handles, mutable identities and live owners with cleanup obligations.
A failure payload cannot smuggle one of these into a diagnostic or cache.

Embedding data does not grant new copy rights. If a later use needs
owned dynamic storage, apply the ordinary [ownership of digits](15-numeric.md#ownership-of-digits)
or other materialization rule there, including `alloc`, `fail oom` and
destruction where required. No reference into the evaluator survives.

## Logical work

Profile 1 allows **1,000,000 reductions per independent root**. Start
with the checked term before optimization. Charge in evaluation order,
immediately before each unit. A final unit that fits succeeds. Stop at
the first unpaid unit. Use mathematical counts or compare with the
remaining balance before subtracting. No counter wraps.

- Charge one per core contraction. Applying a function to its parameter
  group costs one, as does a primitive operation, binding a `let`,
  projecting a field, choosing a match arm or transferring control to
  a handler. Charge executed guards and bodies separately.
- Charge one for the first request in this root for each required static
  specialization, identified by its declaration and static substitution.
  A later call of the same instance pays for its ordinary evaluation.
  Compiling another root first has no bearing on either charge.
- Literals, reads of available bindings, grouping, stage markers and
  bookkeeping cost zero. For `let inc := | (n : u32) -> n + 1`,
  `inc 4` costs two and `2 + 3` costs one. Count the contraction of
  the primitive itself just once.
- In addition, charge each logical element visited by a primitive scan.
  Count scalars for scalar scans and bytes for byte scans, including the
  first mismatch that stops a comparison. Count a requested block copy
  by its units. Ignore physical loads, speculative lanes, representation
  copies and allocator internals. Vectorization must preserve the same
  prefix and stopping point.

For [syntax expansion](03-syntax.md#scoped-extension) the top-level
invocation owns this meter, including all descendants. The separate
depth and emitted-token limits remain in force. [Resource bounds](31-cost.md)
on storage and stack are independent of this reduction count.

### Reuse and failure

Validate [incremental dependencies](32-toolchain.md#incremental-builds)
before reuse. Include the checked code and evidence, static substitution,
target and ABI, profile and charging rules, and all observed inputs.
Record an ordered account sufficient to recover the first unpaid unit
and its source even when only a prefix fits. Compressed counts and prefix
sums can represent straight runs of charges. Replay requests for static
instances against this root's set of already requested instances. Never
cache a private address or skip a required state change.

On **every** invocation a hit charges the same logical work a miss would
require at that point. A saved binding read still costs zero. With five
units available, a call costing one contraction and three scanned scalars
leaves one. In another root, spend two units before reusing that call.
The contraction and two scalars fit. Stop before the third scalar on
both a hit and a miss. Cache eviction and parallel scheduling give the
same result.

Report the demand, offending operation and chain of calls. Exhaustion
cannot be caught by `attempt`. Discard private state. An unfinished
demand, failed evaluation or exhausted root publishes no partial plan,
interface or executable. Never defer the work to startup.

## Stage and acceptance

[Arguments and indices](../tests/effects/staging/known.lyr) and
[private state](../tests/effects/staging/local.lyr) distinguish checking,
execution and native results. The [current checker](../../elaborate/stages.md)
still needs an explicit marker for a sum. The [current evaluator](../../interpret/stages.md)
pools steps across the unit and visits skipped markers in build branches.
The [work model](../tests/models.md#build-work-model)
checks ordered charges, reuse and stopping on supplied traces. It does
not derive the charges of a compiled program.
