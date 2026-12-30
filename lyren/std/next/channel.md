# Texts between tasks

[Library modules of the next dialect](README.md)

`env.std.channel` sends texts from one task to another, also to one on another
[worker](../../generate/turns.md#tasks-on-other-workers). Workers share no memory. So if
several need one value that changes, one worker owns it, and the others ask that one:

```text
let keeper : ref line -> ref (cell u32) -> () / async, net, alloc, state, diverge :=
  | end words -> match channel.receive end with
    | ok (some text) -> (
      cell.set words (cell.get words + u32 (str.len (string.view text)));
      let answer := "${text} is kept";
      let _      := channel.send end (string.view answer);
      keeper end words
    )
    | _ -> ()
```

[owner.lyr](../../../tests/next/channel/owner.lyr) is the whole program, with one worker
that owns the value and two that ask.

| Function | What it does |
| --- | --- |
| `open body` | Lends both ends to `body` and closes them on return, failure or cancellation |
| `pair ()` | Makes a line and gives both ends away, for tasks that outlive the function. The program has to close them |
| `close end` | Closes an end. No task may use it any more |
| `send end text` | Sends a text. The task waits while the line is full |
| `receive end` | Waits for the next text. The answer is `none` once after the other end has finished, and always if it is closed |
| `ask end text` | Sends a text and receives the one that answers it |
| `finish end` | Says that no text follows. The other end can still send |

Both ends can send. The table describes the current stage. With uninterrupted
transfers the texts arrive whole and in order. See [cancellation](#cancellation)
before racing a line operation.

- **An end belongs to one task at a time.** A long text goes over the line in several steps.
  If two tasks send at one end, their texts can mix. So give each task that asks a line of
  its own. That is also faster than taking turns.
- **A line that is full makes the sender wait.** The worker ring holds 32,768
  bytes per direction, including headers. Socket capacity varies. Two tasks
  sending long texts without receiving can wait for each other forever.
- **`none` comes once for a `finish` in this stage.** It consumes a marker.
  Another receive can wait until the peer closes. The full profile seals
  a direction permanently and answers `none` on every read after drain.
- **`open` owns both ends.** It closes the first and then the second before the
  caller sees the outcome, as the [recorded run](../../../tests/next/channel/cleanup.run)
  shows. `body` has them on loan and may
  [give none of them away](../../../tests/next/channel/returned.lyr). Use `pair` when the
  caller needs to [keep an end](../../../tests/next/channel/kept.lyr) or close it explicitly.
  The checker does not see whether a program uses an end of `pair` after its `close`.
  A function without a name writes the types of its inputs, as in
  `| (near : ref line) (far : ref line) -> ...`. What `body` gives has to be an owned
  value, such as a `string`. The checker cannot tell an unrelated `str`, function or
  future from one that holds an end, so it stops the use of either. The constructor
  `held` is public, so a program can still make an end of a bare number.
- **A task leaves its worker only without `fail` in its effects**, as
  [turns.md](../../generate/turns.md#tasks-on-other-workers) says. So `receive` answers
  with an error if it has no memory. If the task allocates itself, put
  `with attempt oom` around that.
- **What a program receives stays in its memory** until it ends, as with
  [connections](tcp.md#what-this-version-does-not-do).
- **The evaluator does not run it yet**, since `receive` pauses inside of an `attempt`. Use
  `lyr run`.

## Cancellation

The [full contract](../../.x/spec/51-channels.md) commits one complete text.
Before commitment a cancelled receive leaves the whole head for the next
receive. A cancelled send publishes nothing. After commitment the transfer
stands, even if the branch later loses a race. A send too large to queue
meets a receiver directly. Cancelling either before their joint commitment
releases the pairing without waiting for more room.

The [current library](channel.lyr) can suspend between requests while the
only record of a prefix belongs to the interrupted task. Avoid reusing a
line after interrupting a transfer on this implementation. Ending the
enclosing `open` closes both ends. Neither a shorter part nor flushing
a suffix in cleanup provides the full guarantee.

The [scheduled probes](../../.x/tests/effects/tasks/channel.lyr) compare
each interrupted run with its uninterrupted partner. On Linux x86-64 at
7423a516 the first receive after [#7797](https://github.com/ubugeeei-prod/lyren/issues/7797)
gave `"hi"` in place of `"1000000002hi"`. In the [#7807](https://github.com/ubugeeei-prod/lyren/issues/7807)
program the first 60,000 bytes and `"after"` arrived as one text of 60,005
bytes. Both controls delivered the original texts.

For a live probe, use the `cases` reader built by the
[replay recipe](../../.x/tests/reproduce.md) in `$work`. Extract the
sources without the schedule annotations in a pipe. Leave the checked-in
claims pending until a driver can enforce and observe the specified cut.

```bash
shard=lyren/.x/tests/effects/tasks/channel.lyr
for i in 0 1 2 3; do
  { printf 'S%d\n' "$i"; sed '/^  environment  *:=/d' "$shard"; } |
    "$work/cases" > "$work/line.bin"
  head -z -n1 "$work/line.bin" | tr -d '\0' > "$work/line.lyr"
  timeout -k 1 10 "$(cat .work/boot-path)" exec --dialect full --native "$work/line.lyr"
done
```

An unexpected winner gives no evidence about the requested cancellation.
Report timeout separately. Replaying a script that supplies intact texts
as independent host answers would assume the behavior being tested.

## How it works

A line between workers is a queue in memory that all threads of the program share, and
only the runtime can reach it. A text goes there and comes out again without the system.
The system has a part only if the receiver sleeps, and then the sender wakes it. The
receiver first looks for the answer for a moment, since that is often sooner there than a
thread wakes. [turns.md](../../generate/turns.md#lines-between-workers) has the details.

A program without workers uses a pair of connected sockets instead, and so does one that
has more than 120 lines open, from the next line on. That is why the effect is `net`. See
[`pair_peers`](../../elaborate/host.md#connections).

## What is missing

[Chapter 21](../../.x/spec/21-resources.md) has a channel for every type that may
go to another task. Its ends are owned values that close themselves, and the program says
how many values fit. This version takes texts only, so a program has to write its values
as texts and read them again. Values need the generator, which already writes the result
of a `spawn` for another worker.
