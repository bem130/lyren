# Connections over TCP

[Library modules of the next dialect](README.md)

`env.std.net.tcp` talks to other programs over TCP. What waits for one of them has the
effect `async`, so the other [tasks](../../.x/spec/29-concurrency.md) run meanwhile, and
everything here has `net`. An `err` holds an [`io_error`](host.md) of `env.std.host`.

```text
$ cat answer.lyr
let env.std.net.tcp
let env.std.host.(io_error)

// Answer one caller with the bytes that it sent.
let main :=
  | () -> tcp.listen "127.0.0.1" 7000 (
    | port -> tcp.accept port (| peer -> answered peer)
  )

let answered :
  tcp.stream -> result () io_error / alloc, async, fail oom, net, state, diverge :=
  | peer -> (
    let desk := arena 5000;
    let data := mut (vector.empty_in desk ());
    match tcp.read_into peer 4096 data with
      | err cause -> err cause
      | ok _      -> tcp.write peer (vector.view data)
  )
```

| Function | What it does |
| --- | --- |
| `listen host port body` | Listens at an address of this machine while `body` runs, which gets the `listener`. The port 0 stands for one that is free |
| `port_of listener` | The number of the port |
| `accept listener body` | Waits for the next caller and gives `body` the `stream` to it |
| `connect host port body` | Calls a port and gives `body` the `stream` |
| `read_into stream most data` | Puts the next bytes, at least one, behind those of the vector `data`. The answer is how many came, and 0 is the end. If `most` is 0, the answer is 0 at once. The vector first makes room for `most` more bytes, or for 65,536 if that is less. If its provider refuses that, `read_into` fails with `oom` and has taken nothing |
| `write stream data` | Sends all bytes, and waits while the other end has no room |

`listen`, `accept` and `connect` give what `body` gives, or the error that kept it from
running. An address is four numbers as in `127.0.0.1`, for IPv4. Names of hosts and IPv6
are missing. If nobody listens at a port, `connect` says `refused`.

[echo.lyr](../../../tests/next/tcp/echo.lyr) is a server and its client in one program,
as two tasks of a `join`. The server clears one vector for the next bytes, so its memory
does not grow.
[crew.lyr](../../../tests/next/tcp/crew.lyr) answers on several
[workers](../../generate/turns.md#tasks-with-connections), which all accept from one listener. In
[rooms.lyr](../../../tests/next/tcp/rooms.lyr) each connection there has a vector in an
arena of its own.

`accept` and `connect` have the effect `state`, and so may the `body` that they take, since a
vector has it.

## When a connection closes

After a successful `listen`, `accept` or `connect`, the scope owns the number and
registers [a close](../../elaborate/results.md#delayed-cleanup) before calling
`body`. It calls `drop_peer` once, before the caller can see the value, catch a
failure or observe the winner of a race. The answer of `drop_peer` is discarded.
If acquisition fails there is nothing to close. Closing an accepted stream leaves
its listener open.

[Return and failure](../../../tests/next/tcp/released.lyr) and
[cancellation](../../../tests/next/tcp/cancelled.lyr) bind the same port again.
Their recorded runs also check the order of the calls.
[The two ends](../../../tests/next/tcp/peers.run) reuse one number for different
connections.

## What this version does not do

Use a listener or stream only inside its `body`. The checker still lets a callback
return a stream. The number then names a closed connection or a later one that
received the same number.

The proposed API distinguishes a scoped loan from an ownership transfer. A test
for the loan should reject returning it or keeping it in a closure. A separate
test for the owned form should move the stream out, use it there and observe
one close when the new owner ends. This needs
[destruction](../../.x/spec/26-destruction.md) of values that a program defines.

1. `listener` and `stream` become types with a destructor that calls `drop_peer`.
2. `accept` and `connect` get forms that give the stream itself. `read_into` and `write` borrow
   it and keep their names.
3. The forms with a `body` become short functions over those, so programs go on to work
   until they change.

The [operations of the host](../../elaborate/host.md#connections) stay as they are.
