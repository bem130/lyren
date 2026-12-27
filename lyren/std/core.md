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
| 2 | [`hash_map` and `hash_set`](next/hash_map.md) that change in place | `map` | `HashMap`, `HashSet` | `hashmap`, `hashset` | The [map](next/map.md) is a tree, so each look takes a walk of comparisons and each change new nodes | done |
| 3 | [`text.builder`](next/builder.md) | `strings.Builder`, `bytes.Buffer` | `String` | `StringBuilder`, `buffer` | A text of many parts copies the first ones again and again | done |
| 4 | [`heap`](next/heap.md) | `container/heap` | `BinaryHeap` | `priority_queue` | Schedulers and searches for the shortest way need the least item over and over | done |
| 5 | [`deque`](next/deque.md) | `container/ring` | `VecDeque` | `deque` | The [queue](next/queue.md) makes a cell for each item and takes from one end alone | done |
| 6 | [`checksum`](next/checksum.md), [`encoding.base64`](next/encoding.md#base64), [`encoding.csv`](next/csv.md), [`encoding.json`](next/json.md) | `encoding/...`, `hash/crc32` | none | `encoding/...`, `json` | Programs trade data with others | done |
| 7 | [`num.big`](next/big.md) | `math/big` | none | `bigint` | [Exact numbers](next/exact.md) stop at 128 bits | done |
| 8 | [`testing.sample`](next/sample.md), [`testing.bench`](next/bench.md) | `testing/quick`, `testing.B` | none | `quickcheck`, `bench` | The programs that measure the steps above keep their own clocks | done |
| 9 | Groups: a vector or a map of vectors, [`hash_map.push` and `change`](next/hash_map.md), [`look_chunks`, `look_runs` and `grow`](next/vector.md) | `slices.Chunk`, `slices.Grow` | `Entry`, `chunks`, `chunk_by` | `chunks`, `chunk_by`, `makei` of `array` | The neighbors of a place, the rows under a key and the cells of a row are lists in a list | done |
| 10 | [`text.scan`](next/scan.md): the lines and words of a file and of the standard input, one after another, and [`fs.open`](next/fs.md#a-file-piece-by-piece) | `bufio.Scanner` | `BufRead::lines` | `lexbuf`, `async/io` | Most programs read their data by lines, and one that read a file went without the passes of Coda | done |
| 11 | [`sorted_map` and `sorted_set`](next/sorted_map.md): a map in the order of its keys that changes in place, with the next key and all between two | none | `BTreeMap`, `BTreeSet` | `sorted_map`, `sorted_set` | `hash_map` has no order, and the [map](next/map.md) that has one makes new nodes for each change | done |
| 12 | `vector`: `insert`, `split_off`, `extend` for items that move | `slices.Insert` | `Vec` | `insert`, `drain` of `array` | The rest of step 1 | waits for [a name for `alloc_error`](#what-the-language-lacks) |
| 13 | `regex` | `regexp` | none | `Regex` in `string` | A search that `find` and `matches` of a [text](next/text.md) cannot say. The [library in S0](regex/README.md) shows the contract | next |
| 14 | `net.url` | `net/url` | none | `net/url` | The [parts of a text with %](next/encoding.md#texts-inside-of-a-url) are here, the address around them is not | open |
| 15 | `compress.deflate` | `compress/gzip` | none | `compress/gzip` | Files and answers of servers come packed, and the [checksums](next/checksum.md) of both formats are here | open |
| 16 | `text.diff` | none for programs | none | `diff` | A test that misses could show the lines that differ | open |

Steps 9 to 16 came on 2026-12-27, when the first eight were done. A step stands before
another one if more programs need it or if it shows more of what makes Lyren slow.
Cryptography stays [an interface](surface.md#cryptography), although Go and MoonBit have
it.

What the three have and `lyren/std` has too: options and results, orders, lists, sets and
maps in order, queues, texts with `split`, `trim` and `replace`, reading and writing of
numbers, bits, mathematics, random numbers, times, paths and files. The
[index of the modules](next/README.md) names them.

What stays out: a type of its own for shared cells (`Rc`, `Ref`), since a loan does most of
that, and `lazy`, which [functional.md](functional.md) decides.

## Speed

The [programs](../../.x/bench/std/README.md) do the same work in each language and have to
print the same line. The times are for a whole process on Linux x86-64, the lowest of 7 and
in brackets the median, in milliseconds.

| Program | Lyren | Go | Rust | MoonBit |
| --- | ---: | ---: | ---: | ---: |
| `sort`: `sort_unstable` of 1,000,000 numbers | 172.8 (173.4) | 151.5 (163.6) | 19.3 (19.9) | 105.7 (106.0) |
| `stable`: `sort` of 500,000 records by a key | 231.8 (233.5) | 135.1 (159.9) | 10.0 (10.4) | 96.2 (99.4) |
| `search`: 2,000,000 searches in 100,000 numbers | 223.4 (229.3) | 229.0 (237.2) | 33.5 (34.4) | 260.3 (265.1) |
| `sweep`: `retain`, `reverse`, `rotate` and `dedup` of 3,000,000 numbers | 63.9 (65.3) | 126.6 (155.1) | 21.5 (22.5) | 33.8 (34.8) |
| `tally`: 4,000,000 counts of 500,000 numbers in a map, then looks and removals | 313.3 (326.6) | 231.7 (242.3) | 156.2 (162.7) | 264.6 (269.7) |
| `names`: 3,000,000 looks for texts in a map of 200,000 | 619.8 (685.6) | 302.5 (334.6) | 378.3 (456.3) | 520.2 (556.2) |
| `lines`: a text of 1,500,000 lines of words and a number | 130.5 (133.4) | 317.4 (435.9) | 45.2 (45.8) | 197.1 (201.8) |
| `timers`: 2,000,000 times the first of 100,000 numbers out of a heap and a later one in | 200.5 (203.5) | 409.5 (427.7) | 94.0 (97.2) | 680.4 (700.4) |
| `window`: the greatest of each 1,000 neighbors among 4,000,000 numbers, then 4,000,000 times the first of 100,000 to the end | 126.6 (130.2) | 50.1 (50.9) | 45.1 (45.4) | 96.4 (96.9) |
| `sums`: the CRC-32 and the Adler-32 of 64,000,000 bytes | 133.3 (134.9) | 29.4 (30.0) | 159.6 (159.9) | 167.0 (167.6) |
| `letters`: 3,000,000 bytes as Base64 and back, 16 times | 196.1 (198.6) | 67.8 (84.9) | | 934.1 (942.0) |
| `rows`: a CSV table of 500,000 rows with five cells, written and read | 293.2 (299.4) | 315.9 (371.8) | | 318.0 (331.0) |
| `documents`: a JSON text of 100,000 objects, read, added up and written again | 273.4 (335.0) | 556.8 (644.6) | | 251.0 (259.2) |
| `digits`: the first 3,000 digits of pi, on numbers of up to 50,000 bits | 445.6 (460.2) | 157.2 (168.2) | | 127.4 (128.7) |
| `powers`: 3^200,000 as a decimal text and back, then 24 powers of numbers of 2,048 bits, divided by a third one | 317.3 (323.4) | 28.1 (30.3) | | 55.9 (56.2) |
| `samples`: 1,000,000 rows of up to 20 numbers that a test draws, then 1,000,000 pairs | 537.2 (556.2) | 641.4 (691.3) | | 424.7 (435.6) |
| `groups`: 3,000,000 numbers under 200,000 keys, each group in order | 460.9 (524.1) | 357.3 (397.8) | 219.1 (264.3) | 316.2 (355.5) |
| `roads`: 1,000,000 places with 6,000,000 neighbors in vectors of their own, and a walk to all of them | 884.1 (1,201.1) | 411.9 (535.2) | 508.9 (635.6) | 607.5 (662.0) |
| `reads`: a file of 1,500,000 lines, written, then read four times by lines and once by words | 535.5 (603.3) | 589.4 (715.3) | 327.8 (331.2) | |
| `spans`: 2,000,000 counts of 500,000 numbers in a map in order, then removals, 1,000,000 next keys, 200,000 sums between two keys and the first 100,000 keys out | 952.2 (1,095.8) | | 504.0 (574.0) | 3,199.3 (3,804.3) |

The library of Rust has no checksums, no encodings, no long numbers and no samples, that of
MoonBit no checksums and no files, and that of Go no map in order. Their `sums` are loops
with a table of 256 numbers. All times are from one session on a shared machine. Where the
median stands far above the lowest time, other work took the memory or the processor.

Before step 1 the first four took 1,409, 2,153, 2,297 and 276 ms. The reports on
[step 1](../../.x/bench/containers.md#a-vector-in-place--2026-12-26),
[step 2](../../.x/bench/containers.md#a-map-in-place--2026-12-26),
[step 3](../../.x/bench/containers.md#a-text-that-grows--2026-12-26),
[step 4](../../.x/bench/optimizer.md#the-first-of-many--2026-12-26),
[step 5](../../.x/bench/optimizer.md#a-row-with-two-ends--2026-12-26),
[step 6](../../.x/bench/optimizer.md#data-for-others--2026-12-26),
[step 7](../../.x/bench/optimizer.md#words-of-64-bits--2026-12-27),
[step 8](../../.x/bench/performance.md#tests-that-draw-values--2026-12-27),
[step 9](../../.x/bench/containers.md#vectors-in-a-vector--2026-12-27),
[step 10](../../.x/bench/performance.md#a-file-by-lines--2026-12-27) and
[step 11](../../.x/bench/containers.md#a-map-in-order-in-place--2026-12-27) say what changed.

What is left, in the order of what it costs:

- Coda has no instruction for the upper 64 bits of a product, which each of its
  processors of 64 bits has. A product of two digits of a long number takes 22
  instructions and a call in its place, and more than half of `digits` goes into such
  products and their sums.
- The decimal text of a long number takes the time of its length squared, in both
  directions. Go cuts the number in halves with a power of ten. `power_in` multiplies
  for each 1 in the exponent, where tables of a few powers would save most of these.
- A vector is the number of a block, which has its length and leads to its items. So
  `xs[i][j]` reads the number, the block and the item, one after another, where the other
  three have the length and the place of the inner row in the outer one. `roads` takes
  twice the time of Go, most of it for the memory.
- A search in a node of `sorted_map` reads for each item where the slots lie and how many
  there are, since Coda moves no load out of a loop. About half of the instructions of
  `spans` are in that loop. It takes twice the time of Rust, which has both in registers.
- Each access to the memory compares the address with its end, and a function asks whether
  the stack has room unless that [is sure](../../coda/graph/frames.md#room-that-surely-is-there).
- `deque` keeps its first slot and its size in the memory, as each record behind a `mut` is
  kept, and reads and writes both for each push and pop.
- The order is a function that the sort calls for each pair. Coda writes only functions of
  a few blocks in place of a call, and a comparison of two loans has more.
- `sort` turns neighbors round in place, where the other three merge through a second
  array.
- `heap` lets two items trade places on each level. Rust keeps the one that moves aside and
  writes it once, at its place.
- `view` of a builder reads the whole text to see that it is UTF-8, although nothing else
  can be in there. A million bytes of ASCII take 0.1 ms.
- A number from a table takes a shift, an addition and a load, where the processor has one
  instruction for all three. `sums` reads eight of them for each four bytes. Go has the
  processor multiply polynomials there.
- A word of a file goes through four small functions, each with a loop or a check, for the
  five letters that it has. `scan.word` takes twice the time of Rust, which looks for the
  words in a line that it knows to be UTF-8.
- A program that starts others, talks over a network or has workers goes [without the
  passes](../generate/program.md) of Coda. Its own work takes two to ten times as long.
- `draw` is an operation, so each number of a sample goes to a handler and back, through
  a call of a function that nobody knows before the program runs.
- A hash of a text asks for each byte by its number, and each of these calls looks up where
  the text stands and how long it is.
- `letters` takes 200 ms where the compiler of step 8 gave 178, in turn on one machine, and
  runs 3 percent fewer instructions. The change came between that step and step 11. Its
  cause is not known.

## What the language lacks

- **A name for `alloc_error`.** `vector.push` gives an element back with its cause when
  storage is refused. A function that pushes several has no type to say so, and that keeps
  `insert`, `split_off` and an `extend` for items that move out of step 1. Items that copy
  have [`vector.append`](../elaborate/vectors.md) since step 3. The maps of step 2 drop
  what does not fit and fail with `oom`.
- **More of a vector in a vector.** Since step 9 an item may be a vector or have one in
  it. `xs[i][j][k] := e;` and a range `xs[i][a..b]` are not checked yet, and no guard
  proves the `j` of `xs[i][j]`. A function that takes `xs[i]` does all three. No
  [slice](../elaborate/slices.md) holds vectors, so `look_chunks` cannot cut a row of rows.
- **More loans in a value.** An `option` holds a shared loan of a box, but no run has one
  that holds a `mut` loan, nor a `result` with a loan of a box. `deque` has `replace` and
  no `update`. A pattern such as `some (x : mut a)` could give it one now.
- **A row of loans.** `vector.push line all` for a line of a scanner is an unsupported
  region. A program that keeps lines makes a text of each.
- **A value that closes itself.** A file is on loan to a function while it is open, since
  no [destructor](../.x/spec/26-destruction.md) of a program runs yet. If the function fails
  in a way that `fs.open` does not know, nothing closes the file.
- **A part of a field.** `p.xs[a..b]` is not checked yet, as a range takes a name in
  front. A `let` for `vector.view p.xs` gives it one.
- **A row of its own.** A generic function that makes an arena and a vector in it cannot
  give that vector on to another generic function, which is an `unsupported region`. So
  [json](next/encoding/json.lyr) makes the vector where the type of its items is known.
- **`none` for the evaluator.** A generic function that pushes `none` into an empty vector
  gives the evaluator no size for the slot if the program names `attempt`. It answers
  "Not evaluated yet", and [btree_edit](next/btree_edit.lyr) puts the first item in at once.
- **A constructor as a function.** `f 3` with `round` for `f`, a constructor with a payload,
  runs in the evaluator alone. A native program needs `(| n -> round n)`.
- **A text with a hole as a `str`.** `parse "${n}"` is unsupported where `parse` takes a
  `str`, since nothing would own the text. A `let` gives it a name, and `string.view` lends
  it.
- **A value that has to be made.** Nothing takes a value of any type and keeps the compiler
  from leaving out the work behind it. So `bench.run` wants a `u64` that depends on the work.
- **An end to one case.** A `missed` returns to the test that said it. A test that goes on
  misses more, and `sample` runs each body to its end.
- **Long programs.** A unit has at most 32,760 [nodes](../syntax/README.md#limits-and-cost),
  and `json` with all that it imports had 30,600. Since step 6 a long unit goes
  [without what it does not name](../build/next.md#modules-and-files).
- **Long chains.** The checker reads a declaration where it is first used, at most 16 within
  one another. `lyr lint` wants each function below its first caller, so a module can have
  no longer chain of calls. A check in the order of the
  [groups](../elaborate/recursion.md) would need no limit.
