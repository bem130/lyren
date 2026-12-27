# Native counted owners

The [checker](../elaborate/sharing.md) decides which handles may move or
cross a task boundary. The [generator](counts.lyr) passes each as one
owned word. Moving it transfers a drop. Only `clone`, `downgrade` and a
successful `upgrade` add a handle. A `view` borrows the payload through
the strong handle and adds nothing.

## Storage and lifetime

[Construction](boxes.lyr) evaluates the payload before requesting a slot
from the selected provider. The unwind stack still owns the payload and
any temporary block until the request succeeds. The [placement
cases](../../tests/compiler/placement/owned.md) check refusal, reverse
field order and a weak handle that outlives the payload.

The [type](counted_types.lyr) records family, strength and payload type.
At run time the slot number plus 2^29 denotes a strong handle and the
number plus 2^30 a weak one. Both fit below the immediate tags at 2^31.
The [runtime](runtime_counts.lyr) uses three words of the same slot.

| Offset | Contents |
| --- | --- |
| 4 | One word of the value or the block of a larger value |
| 8 | Strong count, initially one |
| 12 | Weak count, initially zero. Only a free slot uses this word as a link. |

The last strong release sets its count to zero before retiring the
payload. A subsequent upgrade returns `none`. The final release of both
kinds returns the slot. A retain at the largest `u32` fails with
`out_of_range` before touching the count.

In a [user program](program.md) that can create handles, dropping a
container visits the slots it owns immediately. Deferring the visit until
the next allocation would let an upgrade succeed after `drop (box x)`.
The [test runtime](runtime.md) also accounts for handles in a returned
value. A remaining count leaves an unclaimed live slot and fails the test.

## Workers

[Other workers](turns.md#tasks-on-other-workers) receive a private copy of
the machine. For a direct `arc` capture with an immutable scalar payload,
each worker can read its own copy of the value. All workers must agree on
the strong and weak counts.

The [generator](counts.lyr) scans the whole unit for selections on `rc`
or `arc` before lowering any fork. In such a unit a task can leave only
if it captures at least one eligible strong or weak `arc` directly. The
other captures must be plain values. A mask records the handles among
at most 31 capture words. Tasks that can pause, use connections or name
an arena stay local. The scope must also have a spare worker and use the
default heap. A local that hides the prelude can still restrict parallelism.

Before starting a thread the [parent](program_away.lyr) pins a
[shared record](program_counts.lyr) for each marked capture. Slot tag 254
means that offset 8 holds the address of this record. Handles for the same
slot use one record. Pinning keeps the record available until the join
without adding a strong or weak handle. The last strong release and the
zero test and increment of an upgrade take the same lock. Once the strong
count reaches zero every later upgrade returns `none`, even before the join.
If a thread exhausts its fuel inside the lock, a bounded wait lets the
other workers report a stalled lock and exit.

If the system refuses the thread, the parent undoes the pins and runs
the original frame locally. Once started, a task that can change shared
counts must never run again. On a successful join the parent clears the
transferred handles from its copy of the frame. The last join restores the
local counts and returns the slot if both are zero.

Run `lyr exec --dialect full --native tests/compiler/program/shared_counts.lyr`.
The [program](../../tests/compiler/program/shared_counts.lyr) allows either
order of upgrade and last release. It also checks each outcome separately
and compares two captures of one slot with and without a spare worker.
Handles inside containers and payloads that need cleanup still stay local.
Owned captures in `race`, native atomic and mutex operations and user-defined
payload destructors remain open.
