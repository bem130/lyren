# From construction to cleanup

The [declaration check](declarations.md#destructors) requires a destination
for every construction. The following cases extend ordinary locals and
owned inputs. See [RUN.PROG.404–415](../.x/tests/evaluation/programs/owned_paths.lyr)
for the calls, drops and order observed by the two runtimes.

## Linear patterns

Only an explicit operation can discharge a [linear duty](rules.md).
[linear_cleanup.lyr](linear_cleanup.lyr) checks the resolved names after
type checking. A single unguarded arm or a `let` may open a fresh owner,
directly or through a local. A move to another name preserves the duty.
Each path through the body must reach the declared destructor or a function
that takes the owner into its own cleanup scope. A local function with the
same name cannot stand in for either one. The checker keeps the ordinary
usage errors for a second move and an unused payload.

## Return and branch

[owned_locals.lyr](owned_locals.lyr) recognizes a unary function with a
written signature and one unguarded clause returning a direct construction.
The caller acquires the owner when the call succeeds. Passing the function
as a value, returning a local through an arbitrary expression and returning
an owner from `main` have no such plan.

For a final match on a Boolean name with unguarded Boolean or wildcard
patterns, [owned_inputs.lyr](owned_inputs.lyr) gives each arm the incoming
owner. A transfer hands it on. An arm that keeps it runs its cleanup even
if the arm fails. The decision precedes these scopes, so evaluating the
subject must be unable to fail.

## Moving a field

[Chapter 26](../.x/spec/26-destruction.md#the-checked-interface) requires
the fields read by the destructor to remain available. For a two-box
record and a destructor `| s -> close s.file`, [owned_fields.lyr](owned_fields.lyr)
can reserve `file` when the next binding moves `buffer`. It gives that
field to the same declared helper at cleanup. The ordinary move check
rejects a move of `file` itself. The generated code never passes an
incomplete record as a whole receiver.

In RUN.PROG.413 the body releases the buffer, the helper logs `closed`,
then it releases the file. RUN.PROG.415 checks that order on failure.
More complex destructor bodies, later partial moves and permissions
across module boundaries still need a general analysis of required fields.

## Array elements

For `let xs := [file 1, file 2]` with `file := new u32`,
[owned_arrays.lyr](owned_arrays.lyr) registers one deferred sequence
after construction. Each call takes one slot, from last to first.
The final call consumes the array in the checker. A normal `xs[i]`
still lends a noncopying value. A move of the array has no plan at
the destination and remains unsupported.

The literal must have 1 to 256 direct constructions with numeric literal
arguments. A slot number fits in the [node fact](images.md). In particular
no element can fail while earlier elements await registration. General
expressions need cleanup of that partially initialized prefix.
[RUN.UNIT.343–349](../.x/tests/evaluation/units/owned_collections.lyr)
cover the order among other owners, loans, failure and the effect row.
