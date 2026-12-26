# What a core library needs

[Plan of the standard library](surface.md)

The [plan](surface.md) lists every module and what each one waits for. This page is about
the part of it that ordinary programs reach for first: what the core libraries of Go, Rust
and MoonBit have, what `lyren/std` has of that today, and in which order the rest comes.
Each step ends with programs that measure the new module against these three languages, and
what makes Lyren slow there is repaired before the next step.

Read on 2026-12-26: the standard library of go1.27.5, `core`, `alloc` and `std` of Rust
1.100.1, and `moonbitlang/core` of moon 0.1.20261218.

## Order

| Step | Module | Go | Rust | MoonBit | Why it stands there | State |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | [`vector`](next/vector.md): search, sort, retain, remove | `slices`, `sort` | `slice`, `Vec` | `array` | Every program keeps items in a row, and the steps below are built on one | done, but for [adding items that move](#what-the-language-lacks) |
| 2 | [`hash_map` and `hash_set`](next/hash_map.md) that change in place | `map` | `HashMap`, `HashSet` | `hashmap`, `hashset` | The [map](next/map.md) is a tree, so each look takes a walk of comparisons and each change new nodes | done, but for [values that are vectors](#what-the-language-lacks) |
| 3 | [`text.builder`](next/builder.md) | `strings.Builder`, `bytes.Buffer` | `String` | `StringBuilder`, `buffer` | A text of many parts copies the first ones again and again | done |
| 4 | [`heap`](next/heap.md) | `container/heap` | `BinaryHeap` | `priority_queue` | Schedulers and searches for the shortest way need the least item over and over | done |
| 5 | `deque` | `container/ring` | `VecDeque` | `deque` | The [queue](next/queue.md) of today makes a cell for each item and takes from one end alone | next |
| 6 | `encoding.base64`, `encoding.csv`, `encoding.json`, `checksum` | `encoding/...`, `hash/crc32` | none | `encoding/...`, `json` | Programs trade data with others. The [S0 libraries](README.md) have the rules and the cases | |
| 7 | `num.big` | `math/big` | none | `bigint` | [Exact numbers](next/exact.md) stop at 128 bits | |
| 8 | `testing.sample`, `testing.bench` | `testing/quick`, `testing.B` | none | `quickcheck`, `bench` | The programs that measure the steps above keep their own clocks | |

What the three have and `lyren/std` has too: options and results, orders, lists, sets and
maps in order, queues, texts with `split`, `trim` and `replace`, reading and writing of
numbers, bits, mathematics, random numbers, times, paths and files. The
[index of the modules](next/README.md) names them.

What stays out: a type of its own for shared cells (`Rc`, `Ref`), since a loan does most of
that, and `lazy`, which [functional.md](functional.md) decides.

## Speed

The [programs](../../.x/bench/std/README.md) do the same work in each language and have to
print the same line. The times are for a whole process on Linux x86-64, the lowest of 7 and
in brackets the median, in milliseconds. `names` was measured later, 9 times.

| Program | Lyren | Go | Rust | MoonBit |
| --- | ---: | ---: | ---: | ---: |
| `sort`: `sort_unstable` of 1,000,000 numbers | 185.6 (187.2) | 130.8 (137.6) | 19.5 (20.8) | 105.2 (107.6) |
| `stable`: `sort` of 500,000 records by a key | 261.7 (265.9) | 135.3 (136.1) | 8.8 (9.1) | 96.2 (101.5) |
| `search`: 2,000,000 searches in 100,000 numbers | 250.0 (260.4) | 231.9 (240.2) | 34.0 (35.2) | 259.4 (275.4) |
| `sweep`: `retain`, `reverse`, `rotate` and `dedup` of 3,000,000 numbers | 69.2 (72.7) | 73.8 (77.3) | 21.1 (21.7) | 29.3 (30.0) |
| `tally`: 4,000,000 counts of 500,000 numbers in a map, then looks and removals | 472.9 (521.8) | 242.9 (278.7) | 164.0 (210.9) | 301.7 (307.8) |
| `names`: 3,000,000 looks for texts in a map of 200,000 | 876.7 (945.1) | 352.0 (414.0) | 443.8 (592.2) | 564.0 (609.1) |
| `lines`: a text of 1,500,000 lines of words and a number | 154.0 (155.2) | 164.8 (216.9) | 41.3 (42.5) | 152.2 (174.9) |
| `timers`: 2,000,000 times the first of 100,000 numbers out of a heap and a later one in | 234.5 (237.1) | 408.0 (414.4) | 92.0 (98.7) | 685.9 (700.0) |

Before step 1 the first four took 1,409, 2,153, 2,297 and 276 ms. The reports on
[step 1](../../.x/bench/performance.md#a-vector-in-place--2026-12-26),
[step 2](../../.x/bench/performance.md#a-map-in-place--2026-12-26),
[step 3](../../.x/bench/performance.md#a-text-that-grows--2026-12-26) and
[step 4](../../.x/bench/optimizer.md#the-first-of-many--2026-12-26) say what changed.

What is left, in the order of what it costs:

- Each function that calls another one first asks whether the stack has room for it, and
  each access to the memory compares the address with its end.
- The order is a function that the sort calls for each pair. Coda writes only functions of
  a few blocks in place of a call, and a comparison of two loans has more.
- `sort` turns neighbors round in place, where the other three merge through a second
  array.
- `heap` lets two items trade places on each level. Rust keeps the one that moves aside and
  writes it once, at its place.
- A copy of a few bytes starts the instruction of the processor for long ones, which takes
  three times as long there as two moves that overlap would. Most parts of `lines` have
  1 to 8 bytes.
- `view` of a builder reads the whole text to see that it is UTF-8, although nothing else
  can be in there.
- A hash of a text asks for each byte by its number, and each of these calls looks up where
  the text stands and how long it is.

## What the language lacks

- **A name for `alloc_error`.** `vector.push` gives an element back with its cause when
  storage is refused. A function that pushes several has no type to say so, and that keeps
  `insert`, `split_off` and an `extend` for items that move out of step 1. Items that copy
  have [`vector.append`](../elaborate/vectors.md) since step 3. The maps of step 2 drop
  what does not fit and fail with `oom`.
- **Vectors in a container.** An item that is a vector or has one in it is an `unsupported
  region`, in a vector of vectors as in `hash_map u32 (vector u32)`. The type of the
  container has [no place](../elaborate/vectors.md) for the provider that serves the inner
  one. So a program cannot group items under a key yet.
- **A letter for a loan of a box.** `texts |> by (| (x : ref string) -> string.view x)`
  orders texts, and `a` is `ref string` in it. A native program has no instance for a
  `ref (box u32)`, so an order by what a box holds has to be written out. A loan of a
  record works.
- **A literal as a key.** `hash_map.get hash same "tea" m` is an `unsupported region`, since
  `get` gives a loan and the checker cannot tell that it is not one of the new text. A `let`
  in front of the call gives the text a name, and then it works.
- **More instances.** A program has at most 192
  [instances](../generate/limits.md) of generic functions. One that sorts by many orders
  written where they are used reaches that.
- **Truth values in a text.** `"${b}"` reads numbers and texts, but no `bool`.
