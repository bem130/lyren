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

[Other workers](away.lyr) receive a private copy of the machine. Copying a
count would let a child release a different slot from the one the parent
observes. Before lowering any function, the generator looks for selections
on `rc` or `arc` throughout the unit. It keeps all tasks of such a unit on
one worker, even if a local of the same name hides the prelude. This can
reduce parallelism. The zero test and increment cannot suspend.

Run `lyr exec --dialect full --native FILE` on the source of
[MEM.SHARE.104](../.x/tests/ownership/sharing/counts.lyr). The child drops
its clone under `scope 2`. After the parent drops its handle and awaits
the child, the upgrade returns `none` and the program prints `value false`.
Cross-worker atomic counts, owned captures in `race`, atomic and mutex
payload operations and user-defined payload destructors remain open.
