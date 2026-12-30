# Regular expression matches and captures

[Contents](README.md) · [Text positions](49-unicode.md#positions-belong-to-a-view) ·
[Search laws](46-library-laws.md#searches-with-an-expression)

A match answers two questions. Which bytes may a program borrow? Which
choice did this expression make in this input? In `"ab"` the range [0,2)
is a valid slice. The expression `a|ab` selects [0,1). Its `whole` test
also succeeds. Only the selected match tells a traversal where to resume.

This chapter specifies the full profile of `env.std.regex`. The
[current library](../../std/regex/README.md) has a smaller contract.
The rules use ordinary [runtime indices](10-elaboration.md#runtime-indices),
[loans](26-destruction.md#borrow-checking) and private construction.

## Starting a search

Let t be a shared text view of n bytes and x a compiled expression with
exclusive access to its working storage. Positions are view-relative
`index` values. A candidate start is a scalar boundary, including n.
A search keeps the entire view as context for anchors, word edges and
lookaround. Starting at i never changes the origin to i. Passing a
subview as t starts a new search with that subview as its whole context.

| Operation | Result on success |
| --- | --- |
| `here i t x` | Selected match starting exactly at i, or `none` |
| `next i t x` | Selected match at the least candidate start at or after i with a match, or `none` |
| `first t x` | `next 0 t x` |
| `occurs t x` | Whether `first t x` finds a match |
| `whole t x` | Whether a path matches all of t from zero to n |
| `after h t x` | Next selected match under the [progress rule](#progress-and-consumers) |

The four searches returning a match give `option hit` with the indices
below. Past n both `here` and `next` give `none`. Inside a scalar `here`
gives `none` even for the empty expression. `next` advances to the first
boundary, at most three octets farther. Check these conditions before
starting the engine. Never round a capture or an endpoint of a slice.

The empty expression on `"éx"` distinguishes exact starts from searches.

| Byte | `here` | `next` |
| ---: | --- | --- |
| 0 | [0,0) | [0,0) |
| 1 | none | [2,2) |
| 2 | [2,2) | [2,2) |
| 3 | [3,3) | [3,3) |
| 4 | none | none |

At a given start use the first successful path in the
[expression's order](../../std/regex/README.md#what-an-expression-can-say).
Try alternatives left to right. For repetition prefer another iteration
when greedy and exit when lazy, respecting the bounds. A cycle that
returns to the same control point at the same input position without
progress cannot repeat indefinitely. `whole` adds the end constraint
**before** selecting a path. The [product operations](../../std/regex/README.md#two-expressions-together)
instead select the longest match at the earliest start and have no
numbered subgroups. Preserve the selection policy in the program identity.

A character consumes one scalar, so a match may cut a grapheme. For
example, `.` can select the base of `"か\u{3099}"`. The default dot excludes
LF. In multiline mode `^` and `$` recognize positions after and before LF
as well as the corresponding endpoints. The `\w` set is ASCII letters,
ASCII digits and underscore. `\b` tests whether membership differs on
opposite sides, counting an absent neighbor as outside. `\s` covers
U+0009, U+000A, U+000C, U+000D and U+0020. `[[:space:]]` adds U+000B.
Keep these choices separate from [word segmentation](49-unicode.md#default-word-segments).
No normalization or locale tailoring is implicit.

## What a hit proves

`hit` is a public family with [private construction](18-interfaces.md#loading-and-coherence).
The notation below describes its checked dependencies. No additional
source syntax or runtime tags are required.

| Evidence | What it permits |
| --- | --- |
| Range in t | `part h t` and `slice_at h.from h.to t` |
| Selected whole match in t under x | Range projection, `after h t x` and `groups_of h t x` |
| Participating group k of that match | Range projection on t. Group zero retains the whole match evidence |

1. The read-only fields `from` and `to` are byte offsets i and j.
   Require `0 ≤ i ≤ j ≤ n` and both [scalar boundaries](14-data.md#views-and-evidence)
   in this exact view and revision. A hit also records logically which
   program selected the whole match, its extent and the group number.
   An arbitrary pair of numbers cannot construct a hit.
2. Use the stable identity of the compiled program, including options,
   character profile, capture numbering and selection policy. Separate
   this identity from transient tables, search position and caches.
   Another search with x may reuse its scratch. Replacing x invalidates
   its selection evidence. Distinct program bindings require proof of
   identity, even if they happen to select equal ranges.
3. `part h t` returns exactly [i,j), borrowing t alone, even at i = j.
   No search, validation, allocation or expression loan accompanies this
   projection. A group can be projected after the scratch table is gone.
   Evidence is erased. An offset pair can outlive both inputs but cannot
   authorize a read. A live projected view retains its ordinary loan.
4. Reject a projection on a different view or after an invalidating
   write with `missing_boundary`. A checked rebase of a slice can recover
   **range** evidence. A changed origin can change an anchor. Recheck
   selection before continuing the search in the new view. Reject the
   wrong program or a proper subgroup at a whole-match use with
   `type_mismatch`. When k is dynamic, establish k = 0 before relying
   on whole-match evidence. Equal offsets alone never suffice.

For instance, the range [0,1) from `"a"` splits `"é"`. It is in bounds
on `"b"` but the old match still proves nothing about that input.
A move preserving the same backing, view and live revision can transport
its facts under the [ordinary mutation rules](26-destruction.md#evidence-across-mutation).
Equal addresses after reuse confer no rights.

### Checking external offsets

`check_hit i j t x` returns `result (option hit) index`. Use it to
establish a fresh selection from positions supplied by a file, another
process or an earlier revision.

1. Check the [slice](14-data.md#views-and-evidence) first. Return `err`
   with its first offending offset, in the same order. Do no engine work
   on this path.
2. Run `here i t x` with the original context. Return `ok (some h)`
   only if it selects a hit ending at j. Otherwise return `ok none`.
   Preserve search effects and propagate failure separately.
3. To recover a capture, validate the whole hit and ask for the group
   again. Checking a subgroup's offsets as a whole hit answers a different
   question. To recover only text, use `str.slice`.

| Expression | Input and requested range | Answer |
| --- | --- | --- |
| empty | `"é"` [1,1) | `err 1` |
| empty | `"é"` [2,2) | `ok (some h)` with empty body |
| `a\|ab` | `"ab"` [0,2) | `ok none` despite a successful `whole` |
| `^a` | `"xa"` [1,2) | `ok none` |
| `^a` | the suffix `"a"` [0,1) | `ok (some h)` |

## Captures and scratch

`groups_of h t x` reconstructs the captures on the selected path for h.
It lends a table from x. Until its last use the program cannot search
again with that scratch, move it or destroy it. `group k table` copies
an `option hit` out of a slot, retaining the evidence above and no
table loan. Group zero always gives `some h`. Group numbers start at
one in opening order. A name resolves to that same number.

* Return `none` for a missing number or a group that took no part.
  A group that participated and took no bytes gives `some` with equal
  endpoints. Check the number before any slot multiplication. A maximum
  representable offset is a valid endpoint when the source has that size.
  A sentinel needs a proof that it cannot collide with a legal value.
* Keep the last completed participation on the successful path. Discard
  writes from abandoned alternatives. For `((a)|b)+` on `"ab"` group
  one is [1,2) and group two is [0,1). For `(a)?(b*)(🍵)` on `"é🍵"`,
  group one is absent, two is [2,2) and three is [2,6).
* The explicit [backtracking engine](../../std/regex/README.md#looks-and-references)
  keeps successful positive look captures. A lookbehind can capture
  before the whole hit and a lookahead after it. Bound them by t.
  A successful negative look contributes no captures. `groups` in this
  engine lends the recorded table of its successful search.
* `captured` materializes groups one through the count for the first
  match. It gives `none` when there is no match. Within a successful
  result it writes an absent group as empty text, as does replacement.
  This projection loses participation information.

## Progress and consumers

Take the first match, then repeat `after`. For a hit [i,j) use the following rule.

1. At j = n finish. Never compute n + 1 to request another search.
2. For i = j, resume at the next scalar boundary strictly after j.
3. For i < j, try `next j t x`. Keep a nonempty match starting at j
   and any later hit. If the selected match is [j,j), discard it and
   resume at the next scalar boundary strictly after j. Do not retry a
   lower-priority alternative at the same start.

Starts increase strictly. The empty expression on `"é🍵"` selects gaps
0, 2 and 6. On an empty input it selects the sole gap once. There can be
n + 1 selections. Use [exact counts](43-operations.md#traversal) and keep
exhaustion separate from the largest valid offset.

`fold` visits each selected hit once. `split` ignores empty delimiters
at zero and n, then emits all intervening fields, including empty fields
and the final suffix. `replace` substitutes at **every** selected hit
including empty edge hits. Its copy cursor follows the end of the last
substitution, independently of the search cursor. With the empty expression
on `"é"`, splitting gives one field `"é"` and replacing by `"-"` gives
`"-é-"`. Replacing by `"$0"` preserves the source bytes.

Invoke each consumer before requesting a further match. A failing
callback prevents all later searches and their effects. Preserve already
committed effects. A builder may retain an accepted prefix on failure.
Never scan inserted text or expose a partially initialized hit.

## Cost and stage boundary

Require constant work and no allocation for a proved projection or
indexed group lookup. Returning a hit needs just the two indices once
its dependencies are checked. No mandatory object identity, owner copy
or heap allocation per capture. A search may request storage, reuse its
working state and fail with `oom`. Account for these effects when they
can occur, including capture reconstruction. A default search on a fixed
regular program takes linear work in the input length with program costs
accounted separately. Repeated searches may inspect overlapping suffixes.
A bound for one search does not certify a linear bound for a fold.
Never fall back implicitly to backtracking. Exhausting its explicit
step budget raises `out_of_steps`, never a successful absence.

The [current stage](../../std/regex/hits.lyr) exposes a constructible
pair of `u32` offsets. It checks scalar boundaries for exact starts and
for raw spans entering `after` or `groups_of`. Its `part` still gives `""`
on an invalid range. Use `str.slice` to validate a range or `check_hit` to
[verify selection](../../std/regex/ways_spec.lyr) at run time. The returned
pair alone cannot enforce identity on later uses.
The [library tests](../../std/regex/spec.lyr) and [stage controls](../tests/operations/unicode/regex_stage.lyr)
exercise the executable rules. The [full cases](../tests/operations/unicode/regex_views.lyr)
also require the indexed family, target widths and static refusals.
