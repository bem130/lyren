# Numbers and text

[13 · Independent proof solver](13-solver.md) · [Contents](README.md) · [15 · Numeric profile 1](15-numeric.md)

[Specification](README.md) · Book pp. 38, 45, 78–79, 290–294 · R096–R141, R189–R228

## Literal elaboration

Parse the sign-sensitive value before checking the destination range. Retain the spelling separately for edits. A numeral supplies an exact coefficient, radix and exponent until the destination is chosen. Hexadecimal `0x1.8p+1` denotes 24 times two to the power −3, hence 3. Decimal `1.25e-2` denotes 1/80. A range `0..10` has no fractional part. Reject token suffixes such as `42u32`. Use `u32 42` or an expected type. Accept `-128` at `i8` and reject positive 128 there. A space between the sign and the digits changes nothing. Never truncate an out-of-range literal.

Solve constraints before defaulting. Unconstrained whole numbers default to arbitrary precision integers and unconstrained decimals to `rational`. A generalizable pure `1 / 3` can instantiate independently at exact and floating types. A resolved rational needs explicit approximation. A resolved machine type cannot silently widen. A type-directed constructor such as `uint 64 3` selects the width and checks the value. Where the type expected of a numeral is `new t` for a number type `t`, the numeral is the application of its accessible ordinary constructor, checked at `t`. An explicit constructor matrix cannot be bypassed. The short name `u64` denotes that specialization. Use target index width for indexing and explicit widths for persistent data. Cross-compilation must never substitute the host width.

## Arithmetic

Apply [operation preconditions](30-execution.md#operation-preconditions)
to shifts and explicit range-restricted conversions. Range checking never
permits implicit narrowing or changes an explicitly wrapping operation.

See the [division contract](16-division.md) for stage boundaries, signed overflow and proof-directed failure handling.

| Expression or condition | Required observation |
| --- | --- |
| `u8 255 + 1` | Zero. Unsigned operations reduce modulo two to the width. |
| `div (-7) 3` and `mod (-7) 3` | −3 and 2. Round the quotient down. |
| `quot (-7) 3` and `rem (-7) 3` | −2 and −1. Truncate toward zero. |
| Minimum `i8` divided by −1 | −128 at that width. |
| `/` on resolved integers | Reject in full Lyren. [S0 revision 7](s0/) has a distinct unsigned instruction [#64](https://github.com/ubugeeei-prod/lyren/issues/64). |
| `0.1 + 0.2` | 3/10 at `rational` and 0.30000000000000004 at `f64`. |
| Fixed-width shift by the width | Reject a known invalid count. Require a bound or a check for dynamic input. |

Keep these results across optimization levels and `comptime`. For both integer division pairs, reconstruct the dividend from quotient, divisor and remainder in the applicable arithmetic. Reject a statically zero rational denominator. Keep a possible failure for a dynamic exact divisor until nonzero evidence is available. IEEE division follows floating rules. Normalize rational values to coprime numerator and positive denominator. An immediate integer sum and rational normalization whose intermediates fit the immediate representation need no heap. Account for possible storage growth in arbitrary precision operations.

Boolean operations use `∧`, `∨`, `^^` and `¬`. Express NAND and NOR by negating conjunction or disjunction. Fixed-width addition wraps. Use `checked.add` for a result, `overflowing.add` for an overflow flag or `saturating.add` to clamp.

The same three words before `.sub` and `.mul` bound `-` and `*`. On two operands of a fixed-width type `t` each form asks whether the exact result fits `t`. `checked` gives an `option t`, which is `none` when it does not. `overflowing` gives the flag alone, a `bool` that is `true` then. `saturating` gives a `t`, which is then the end of the range that the result passed: `saturating.sub (u8 3) 4` is 0 and `saturating.mul (i8 64) (-3)` is −128.

Use `&`, `|`, `^` and `~` for strict bit operations and `**` for power. Keep logical demand separate from bit selection. Vectorization must preserve the scalar contract, including overflow, evaluation of active lanes, strict floating order and tail bounds. See [resources](21-resources.md) for memory access.

## Approximation and mathematical evidence

Round literals directly to their destination. Strict binary32 and binary64 round after each operation, with nearest ties to even. Thus 16777217 rounds to 16777216 at `f32`. Preserve the sign of zero even in constant pools. Reciprocals can observe it. IEEE comparison with NaN differs from path reflexivity. A finite float converted back to a rational yields its stored binary value.

```lyren
let env.core.(arith.(fma), num.(f32))

let x        := f32 4097

let separate := x * x - 16785408

let fused    := fma x x (-16785408)
```

The exact product is 16785409. The separate result is zero and the fused result is one. A strict backend cannot silently contract, reassociate or reorder reductions. Relaxations require an explicit contract such as `fast f32`. See the [numeric profile](15-numeric.md).

Generate constants at the requested precision. Do not round through `f64`. Fixed decimal output respects the requested scale independent of sink. For a computable real, supply an approximation function from natural precision to rational and evidence that the absolute distance is at most `1 / (2 ** n)`. Erase the evidence after checking. Arbitrary mathematical reals need no such function. An algebraic FFT identity and a floating implementation error bound are separate obligations.

Library constructions carry their own laws. Complex numbers use the component arithmetic. Interval products must account for all endpoint sign combinations. Dual multiplication propagates the product rule. Forward and reverse differentiation must agree on the same polynomial. Symbolic multiplication constructs terms without evaluating free variables. Reject incompatible units and mismatched matrix dimensions. Multiplying a 2 by 3 matrix by a 3 by 5 matrix produces a 2 by 5 matrix.

## Text representations

- `char` holds one Unicode scalar. Reject surrogates and multi-scalar literals. An emoji can be one scalar encoded in four bytes. ASCII-restricted views reject non-ASCII data. Its literal is the scalar or one [escape](03-syntax.md) between single quotes and has this type without an annotation. Two of them compare and order by their scalars, a pattern matches one, and an integer type that holds every scalar converts one, as in `u32 'a'`. No numeral is a `char` and no arithmetic takes one.
- `str` owns valid UTF-8. Its shared loan `ref {r} str` denotes a whole text
  or a subview for region r. Its address and byte length survive generic
  instantiation, including `ref a` at `a := str`. An exclusive loan `mut str`
  permits changes to the owner. A view cannot outlive the owner or overlap
  a conflicting change.
- `bytes` is `slice u8`, a shared loan of arbitrary octets. Like `ref str` it
  copies. Every rule on [slices](30-execution.md#indexing) applies to it.
- Project UTF-8 to bytes without re-encoding. Validate the complete sequence before constructing a text view. Distinguish malformed source, invalid escapes and failed runtime decoding. Reject interior zeros when constructing a zero-terminated C string. Use separate OS path and native string boundaries.
- A literal without holes is a pattern. It matches a text with the same bytes, so `"é"` and `"\u{e9}"` are one pattern, and `"e\u{301}"` is another. It borrows the text to compare it, and a value beside it moves only if the whole pattern matches and its [guard](06-guards.md) holds. No list of literals takes every text, so a match on one needs a name or `_`.
- A [text pattern with holes](#text-patterns) binds parts of the same view.
- Reject `s[i]`. A byte range `s[i..j]` requires ordered in-bounds endpoints at scalar boundaries. Choose `byte_len`, `chars` or `graphemes` explicitly. Precomposed é has two bytes and one scalar. An e followed by combining acute has three bytes and two scalars. Both have one grapheme. Ordinary text comparison distinguishes them. Explicit `nfc` makes them equal. Identifier resolution applies NFC while retaining original spelling.

**Stage spellings.** This chapter uses the [agreed text type][loans].
Until the rename, the [next library](../../std/next/text.md) and its
executable cases spell the owner `string`, the view `str`, an explicit loan
`string.view s` and the module `env.std.text`. The [copy tests](../tests/ownership/text/copies.lyr)
use `string.copy` for `str.of`. The target has one owner and the ordinary loan
rule, with no second text type or view conversion.

### Text operations

Use the [edition's Unicode profile](03-syntax.md) for runtime, compile
time, constant folding and editor previews. Profile 1 pins Unicode
17.0.0. The profile participates in table, artifact and proof identity.
Do not inherit host locale or operating system segmentation. See
[Unicode algorithms](49-unicode.md) for positions, streaming and normalization.

```lyren
let env.std.(iter.(count), str.(byte_len, chars, graphemes, slice, slice_at))

let s      := "か\u{3099}"

let octets := byte_len s

let scalars :=
  s
    |> chars
    |> count

let clusters :=
  s
    |> graphemes
    |> count

let base   := slice_at 0 3 s

let suffix := slice 3 6 s
```

The counts are 6, 2 and 1. Both ranges select whole scalars, yet both
split the same grapheme. Use the slices emitted by graphemes when a user
operation must keep each cluster together. A cluster count does not give
terminal width, glyph count or a safe cursor position in rendered text.

Import these operations from `env.std.str`. The [core and allocation
profiles](19-services.md) restrict them by their actual effects. The
[operations on views](#operations-of-the-prelude) and these signatures
describe the same bindings. A returned view keeps the loan of its source.

| Operation | Inputs | Result |
| --- | --- | --- |
| byte_len | ref str | index in constant time |
| as_bytes | ref str | shared slice of the same octets |
| boundary | index, ref str | decision for a scalar boundary in this view |
| cut, cut_last | ref str separator, ref str source | option (ref str, ref str) |
| slice_at | index, index, ref str, inferred range proof | ref str |
| equal | ref str, ref str | bool, exact octets |
| compare | ref str, ref str | ordering, lexicographic unsigned octets |
| is_nfc | ref str | bool, exact NFC check |
| canonical_equal | ref str, ref str | bool, canonical equivalence |
| nfc | ref str | normalized / alloc, fail oom |
| nfc_in | provider R, ref str | normalized in R / provider effects and failure |
| as_str | ref normalized | ref str |

`cut sep s` returns the parts before and after the first occurrence of
`sep` in s. `cut_last` chooses the last, including overlapping occurrences.
Both return `none` when absent. For an empty separator the split is at
zero or the byte length respectively. Both parts borrow s alone.
Thus `cut "=" "x=y=z"` gives `some ("x", "y=z")`. Only a range projection
uses two offsets. See the [separator laws](../../std/next/text.md#signatures-and-laws).
[Exact search](49-unicode.md#searching-the-original-text) also specifies repeated
matches, borrowed fields, replacement and cost bounds.

### Views and evidence

Validate the entire supplied region under [RFC 3629](https://www.rfc-editor.org/rfc/rfc3629#section-4).
An isolated continuation, overlong form, surrogate encoding, scalar above
U+10FFFF or truncated final sequence fails at its first byte. Report the
lead offset even when a later byte establishes the error. Keep embedded
NUL, initial U+FEFF, noncharacters and original line endings. The source
lexer has its own BOM and recovery rules. A streaming decoder may carry
at most three unfinished bytes plus their origin across chunks. Only a
final close turns an otherwise valid incomplete prefix into truncation.
A contiguous borrowed result requires contiguous live backing storage.

For n bytes, boundary i holds at zero, n and each scalar start. At an
interior offset check that the octet is outside 0x80 through 0xBF.
Use view-relative half-open byte offsets throughout. Check `slice i j s`
and its range spelling in the following order, stopping at the first error.

1. If j exceeds n, report j.
2. If i exceeds j, report i.
3. Check i then j for a scalar boundary and report the failing offset.
4. Return a subview sharing the origin, advanced by i with length j minus i.

Even an empty interval must start at a boundary. No endpoint is clamped.
Compute differences only after ordering and bounds checks. Nested slices
use the new view as their origin for diagnostics. Validation and slicing
transfer no ownership. No safe mutation, relocation, reset or release
may invalidate a live view. A mutable byte edit must restore validity by
construction or return to the bytes domain until validation succeeds.

`slice_at i j s` takes the same terms and requires checked evidence of order,
bounds and both endpoints. Infer it from literals, successful decisions
and iterator boundaries. In the `ok` arm of `slice i j s`, the same
`slice_at i j s` needs no further test. Reject a missing fact under
`missing_boundary`. Never insert a fallible slice to supply it. A proof
names the exact view, offsets and live revision. Equal lengths, addresses
or normalized spellings cannot transfer it. Rebase by checked offset
arithmetic through a known subview. Erase proofs and redundant checks
after verification. No mandatory revision word, scalar index, allocation
or UTF-8 rescan accompanies `slice_at`.

For `"é"`, `slice 1 1` gives `err 1`, while `slice 2 2` gives `ok ""`.
In the view `slice_at 1 3 "xé"`, the bad offset is still 1.
See [ranges](../tests/operations/unicode/ranges.lyr), [proofs](../tests/operations/unicode/proofs.lyr)
and [changes of view](../tests/operations/unicode/views.lyr).

### Literal ownership

A text literal without holes defaults to `ref str` over immutable program
storage, including empty, raw and multiline literals. It requires no
per-use allocation. An owner expected at construction instead requests
an independent `str`. A binding fixes the choice. Use
`str.of : ref str -> str / alloc, fail oom` to own a named view.
An owner supplies a shared loan where one is expected. A view cannot
silently become an owner.

Outside [templates](#templates), a hole always constructs an owner, even
for one hole or a folded expression. Like `str.of`, owned literals and
interpolation require `alloc, fail oom` in addition to the effects of
the holes. For example, `show : u32 -> str / alloc, fail oom` can return
`"${n}"`. A bare `u32 -> str` cannot. As in [storage contracts](25-placement.md#storage-in-contracts),
`attempt` can handle the failure and choosing an arena still uses `alloc`.
Check the row before folding, destination passing or inlining. A later loan, comparison
or log call does not change the row of an owned argument. See
[borrowing a rendered text](#rendering-a-value).

Evaluate holes once in source order. Retain what each rendering needs
before evaluating the next hole. Once all holes succeed, use the same
storage rule as `str.of`. Check the full UTF-8 byte length without wraparound.
For a nonempty result request that many bytes once at byte alignment. An
empty result has no backing request and still moves as an owner. An
unrepresentable size or a refused request raises `fail oom`. Apply
[partial initialization](25-placement.md#destination-passing) to temporaries
and the destination. Publish the owner only on success. A failed argument
invokes no consumer and writes no prefix to its sink. Earlier effects of
the holes remain visible. Fusion must preserve these observations,
including observable requests and refusals. An explicit template or
writer can avoid the intermediate owner, with the effects and partial
writes of its own contract. See the [construction cases](../tests/ownership/text/construction.lyr).

The standard log operation, text patterns, comparisons and rendering a
hole read an owner by shared loan. End the loan after the read. A buffered
logger must consume the bytes or secure its own storage before returning.
An explicit consuming call inside a hole still consumes. Returning,
passing by value, capturing by move and extracting a field follow
[copying](21-resources.md#copying) after generic instantiation.

### Reusing a text prefix

In `"${out}!"` the first hole reads `out`. Even at the last use of `out`,
the [request](25-placement.md#what-the-provider-observes) is for
the entire result. Start with a borrowed empty text. Appending
`"a"`, `"é"` and `"!"` by three interpolations requests 1, 3 and 4
bytes, in order. An arena that refuses the third request must still
see it. Deliver `fail oom` to the enclosing handler on every target,
including [Wasm](https://github.com/ubugeeei-prod/lyren/issues/7542).
Spare physical space cannot turn refusal into success or a trap.

A backend may keep the prefix in place when it proves all of the following.

- The old owner has no further use on success. Finish every dependent
  read before overwriting its source, including later holes borrowing the same text.
  No live view, pin, address observation or cleanup can distinguish
  the change. Recheck or transport any range evidence for the new view.
- Preserve the chosen provider, request order, refusals, releases and
  [budget charges](31-cost.md#composition). Only private storage can
  grow ahead of the requested length. Never write beyond a grant.
  A failed construction leaves any prefix live on that path intact.

For k successful appends to an initially empty text, let B be the final
byte length. When the above conditions permit geometric growth in
private storage, require O(k + B) byte work across the chain, apart from
computing the new parts and provider work. Count every move and scan
of the prefix, including any search for the end. Its length is known.
Writing each result from scratch for k one-byte appends would cost
k(k + 1)/2 byte writes
([#7507](https://github.com/ubugeeei-prod/lyren/issues/7507)).

For the same bound on successful appends with an observable provider use a
[builder](46-library-laws.md#texts-in-place). Each `add` reserves the
whole incoming part under the [vec rule](43-operations.md#reserve-and-relocation)
before writing. With the default vec the example requests 1, 3 and 6 bytes. On refusal
the previous bytes and length survive. A live `view` precludes an
overlapping write. Read the result once at the end. See the
[provider trace](../tests/ownership/text/prefix.lyr).

### Operations of the prelude

Import `str` as a [declared word](17-library.md#declared-words). A local
`str` hides its operations too. These operations are total and allocate
nothing. The text comes last. Use the [target index](24-layout.md#a-checked-domain-per-type),
`uint env.target.index_bits`, for `str.len`, `byte_len`, `slice.len`,
`vec.len` and every byte offset, including errors. Carry that type through
checking, evaluation and lowering. Check any narrowing at an implementation
boundary. A 64-bit target must report `err 4294967296` for
`slice 0 4294967296 ""`. A 32-bit target rejects that literal at `index`.

| Operation | Type | Answer |
| --- | --- | --- |
| str.len | `ref str -> index` | byte length, in constant time |
| str.get | `index -> ref str -> option u8` | the byte, or `none` past the last |
| str.slice | `index -> index -> ref str -> result (ref str) index` | subview or [first bad offset](#views-and-evidence) |
| str.bytes | `ref str -> bytes` | the same octets, in constant time |
| str.from_utf8 | `bytes -> result (ref str) index` | view or [first malformed sequence](#views-and-evidence) |

Equality and order read the views of their text operands by the
[comparison rules](#comparison-and-normalization). A guard or `decide_bool`
can decide equality. A literal beside a view stays a view. `str.get 0 s`
reads a byte.
[Bracket indexing](30-execution.md#indexing) of a text stays rejected.

### Traversal and chunking

Both sources use the [pull protocol](43-operations.md#one-traversal-protocol).
`chars` emits Unicode scalars. `graphemes` emits nonempty borrowed subviews
under the [default extended rules of UAX 29](https://www.unicode.org/reports/tr29/tr29-47.html#Grapheme_Cluster_Boundaries).
Both cover the input in order, preserving exact octets. Empty input
emits nothing. Each grapheme view borrows the original stable text and
may coexist with later views. A recycling buffer instead requires the
lending protocol or an explicit copy.

[Lines](49-unicode.md#lines-and-their-endings) use the same protocol.
`lines` yields bodies without LF or CRLF. `line_spans` takes an explicit
ending policy and preserves the original separators. An empty body still
consumes an ending. A final lone CR is data under the default policy.

[Fields and trimming](49-unicode.md#fields-trimming-and-word-boundaries)
use ASCII blanks for `words` and `trim`. Pass `char.space` to `fields_by`
or `trim_by` for Unicode whitespace. `word_segments` preserves every
byte under the default Unicode word boundary rules.

[Counting](43-operations.md#traversal) gives a `nat`. Each scalar consumes
at least one byte and each cluster contains at least one scalar. After
any prefix, emissions are at most the byte length of the original view.
Carry this upper bound through traversal. When it proves that every
increment and the result fit fixed storage, the count adds no arithmetic
effects. The bound gives no exact count. A fused fold can decode or
segment directly, with no collection, but must preserve pull order,
early stopping and cleanup. See the [text decisions][text].

A fresh traversal treats its view as a complete text. A chunk boundary
within one traversal has no such meaning. Preserve CR/LF, Hangul, Indic
linker context, pictographic joiner context and regional indicator
parity. Never emit an unfinished cluster merely because a chunk ended.
A cluster may have unbounded byte length. A streaming producer unable
to retain its backing must offer fragments or request explicit storage.
A parallel split needs a proved break with sufficient incoming state,
or a summary and reconciliation step equivalent to sequential scanning.
For example three regional indicators group as two then one. Starting a
new traversal at the second groups the last two together.

### Comparison and normalization

Exact equality compares lengths and octets. Compare uses the first
different unsigned octet, with a proper prefix ordered first. An exact
key hashes the same octets. No implicit normalization, case folding,
locale collation or trailing zero handling. Canonical equality compares
the NFC sequences under [UAX 15](https://www.unicode.org/reports/tr15/).
Its key dictionary hashes that same canonical form. A proof of canonical
equivalence cannot replace a Path between the original byte sequences
or authorize sharing offsets. Keep dictionary identity in lookup and
optimization. Compatibility folding and case folding require separate
named operations.

Preserve equal combining classes in stable order, apply composition
blocking and include algorithmic Hangul composition. A quick check
returning Maybe must be resolved before making a Boolean decision.
Allocation-free tests may revisit immutable input to handle unbounded
combining sequences. Do not promise a constant buffer and a single pass
for arbitrary normalization. Never insert separators or truncate marks.

A [normalized result](49-unicode.md#normalized-views) carries NFC evidence
and either a source loan or an owned `str`. Only the defining module may
construct one. If already NFC, return the original view without a provider
request. Otherwise construct a complete owned result, discharging scratch
and partial output on failure. The caller retains its input. The joined
result type conservatively retains the loan until the owned alternative
is established. Charge provider effects unless the borrowing path is
proved. Appending two NFC texts can create a new composition, as with
`"か"` and `"\u{3099}"`. Recheck the join with sufficient context or
invalidate the evidence. No fixed lookbehind suffices in general.

A byte fast path must preserve the first error offset and avoid
overreads at every tail. ASCII suffices for scalar counting and NFC,
but CR followed by LF still forms one grapheme. Link the normalization
and segmentation tables only for reachable operations. Their production
acceptance requires the pinned [normalization vectors](https://www.unicode.org/Public/17.0.0/ucd/NormalizationTest.txt)
and [break vectors](https://www.unicode.org/Public/17.0.0/ucd/auxiliary/GraphemeBreakTest.txt).
The [bounded model](../tests/models.md#grapheme-model) covers a smaller
alphabet and makes no claim of complete Unicode conformance.

## Text patterns

In a clause or a `match` arm the fixed parts of a text literal test
the subject and the holes observe parts of it. For example, reading an
assignment only needs a loan of the line.

```lyren
let env.core.(
  mem.(ref),
  option.(none, option, some),
  text.(str),
)

let value : ref {r} str -> option (ref {r} str) :=
  | "${key}=${v}" when key = "tea" -> some v
  | _                              -> none
```

On `"tea=a=b"` this returns a view of `"a=b"`. On `"tea="` the answer
is a view of the empty suffix. On `"coffee=tea=b"` the guard fails.
Trying another split is never an alternative to trying the next clause.

### Reading holes

Apply the [literal rules](03-syntax.md#literals) once to the entire
literal. Retain the source span of each hole and each fixed piece.
Raw text and an escaped dollar keep their literal meaning. The same
braces can enclose an expression in a value and a **pattern** here.
The expected subject is text, read through a shared loan. A text
pattern cannot choose ownership, convert `bytes` or call a template's
`hole` operation. Resolve it without searching for a function named
`cut` in the caller's scope.

A hole takes a fresh name, `_`, or an
[extractor pattern](06-guards.md#extractor-patterns) with its payload
pattern. A single name always binds the entire captured view. Apply
ordinary lexical scope and [binder identity](03-syntax.md#tokens-and-source-spans)
to the whole clause. Reusing a binder is an error. For an equality
test bind two names and write `when left = right`. Reject an empty
hole, an expression such as `${n + 1}` or adjacent holes. Diagnose the
second hole when the decoded separator is empty, including next to
`_`. Adjacency is still valid in a [value](#quotation-and-interpolation).

### Deterministic decomposition

For k ≥ 1 holes, write the decoded pieces in order as P₀ through Pₖ.
P₀ and Pₖ may be empty. Each interior piece must contain at least one
byte. Match the whole current view, using [exact search](49-unicode.md#searching-the-original-text).

1. Require P₀ as a prefix. In the remainder require Pₖ as a suffix.
   Reserve both spans. They cannot overlap. Any missing piece fails
   this pattern without invoking a hole.
2. For each interior piece in order take its first occurrence wholly
   inside the remaining middle. The bytes before it form the next
   capture. Continue just after it. A miss fails the entire decomposition.
   The final capture is everything left in the middle.
3. Only after all spans are known, visit the holes left to right.
   Bind names provisionally, skip `_` and apply each extractor once to
   its **entire** view. A payload mismatch or `none` ends the attempt.
   Skip subsequent holes. Preserve effects already performed. A failure
   effect propagates through the ordinary handler rules.
4. Continue the surrounding pattern and then its [guard](06-guards.md).
   On mismatch or false, release the provisional results and try the
   next arm with the original subject. Never revise an earlier split.
   Only success commits moves. A text pattern with holes contributes no
   [coverage](53-coverage.md#structural-cases), even `"${x}"`. Supply an
   exhaustive alternative.

Every capture may be empty. A slash, NUL, line break or combining
mark has no special status. A fixed piece can separate two scalars of
one grapheme. Exact UTF-8 matches preserve scalar boundaries. No
normalization, collation or repair occurs. The rule applies inside
constructors and in any input column with the same evaluation order.

| Pattern | Subject | Result |
| --- | --- | --- |
| `"${x}ab"` | `"abab"` | `x` is `"ab"` |
| `"ab${x}bc"` | `"abc"` | Miss, the two pieces would share b |
| `"${x}aa${y}"` | `"aaa"` | `x` is empty and `y` is `"a"` |
| `"${x}-${y}-${z}"` | `"a--b-c"` | `"a"`, `""`, `"b-c"` |
| `"${x}\u{3099}${y}"` | `"か\u{3099}が"` | `"か"` and `"が"` |

For unconstrained holes, taking the earliest delimiter leaves at
least as much suffix available as any successful decomposition. Apply
this argument at each step. It proves completeness for the fixed
pieces alone. An extractor or guard that would have succeeded with a
later delimiter still gets just the chosen decomposition.

### Evidence and cost

A capture is a shared subview, even of a mutable subject. Its endpoints
supply the [range evidence](#views-and-evidence) for that subject and
revision. A name can return the loan of an input as `value` does.
A projection through a local owner cannot escape, even when empty.
To keep it, construct an independent owner with `str.of` before the
loan ends. Apply [result loans](26-destruction.md#loans-of-results-callbacks-and-failures)
to extractor results, including closures and failures. A suspended
extractor must retain every still-needed view.

On success the alternating sequence of pieces and **original spans**
partitions the subject. Its byte lengths sum exactly to the subject
length. This is checked evidence, available before running user code.
A recursive call on a capture can use strict decrease in byte length
when a fixed piece is nonempty. A capture alone gives no strict bound.
Erase verified range and length proofs. They imply no new Path between
owners and no right to mutate a subview.

Reinsert the captured texts into the same literal and successful
construction reproduces the exact subject. The converse need not hold.
Writing `"${x}:${y}"` with `x = "a:b"` and `y = "c"` and reading it
gives `"a"` and `"b:c"`. Neither the spelling of an extractor result nor
its invertibility is assumed. Interpolation retains its
[construction effects](#literal-ownership).

For n subject bytes and m fixed bytes in one arm, structural matching
takes O(n + m + k) worst-case work. Stop each forward search at the
first hit and charge it only for bytes through that hit and preparation
of its piece. No search restarts from the beginning. Capture offsets
need at most O(k) words fixed by the pattern, with no provider request,
substring copies or Unicode tables. Preserve the order and number of
observable calls across arms, even when sharing prefix tests.

### Matching path segments

In `env.std.http` the extractor
`segment : ref {r} str -> option (ref {r} str)` accepts a **nonempty**
view containing no U+002F. It returns `some` of that very view on
success and `none` on failure. It is pure, takes at most linear time
and needs constant space. For example, given `get` and `segment` from
this module, `(get "/notes/${segment id}")` takes `/notes/7` and
passes over both `/notes/` and `/notes/7/edit`. Write `${id}` to take
the whole tail instead. A route for an empty component can use an
exact literal.

The extractor sees exactly the input supplied. The
[URL parser](../../std/next/url.md#the-parts) retains `%2F`, so
`segment "a%2Fb"` succeeds with all five bytes. The current
[HTTP reader](../../std/next/http.md#requests) already decodes the
path. It gives `get` the path `/notes/a/b` for `/notes/a%2Fb`, so
the single-segment arm misses. Decoding again could change the meaning
of `%252F`. When encoded delimiters must remain data, separate the raw
components **before** decoding each one once, as in
[RFC 3986 section 2.4](https://www.rfc-editor.org/rfc/rfc3986#section-2.4)
and [section 3.3](https://www.rfc-editor.org/rfc/rfc3986#section-3.3).
A segment match grants no permission to use the result as a file path.

See [#4555](https://github.com/ubugeeei-prod/lyren/issues/4555),
[pattern cases](../tests/types/text/patterns.lyr) and the
[decomposition checks](../tests/operations/unicode/decomposition.lyr).
The [current stage](../../elaborate/guards.md#text-patterns) can run
the primitive checks before it supports the pattern syntax.

## Quotation and interpolation

Decode `\u{1f600}` as a scalar and `\xff` in bytes as one octet. Reject unknown ordinary escapes. Empty quotes produce empty text. `raw` preserves backslashes and interpolation markers. Multiline quotes preserve interior line breaks and strip the closing delimiter's indentation, retaining relative indentation. Four quotes can enclose three consecutive quotes. Retain source spans through decoding.

```lyren
let price := "x=${1.5 |> fixed 2}"

let query := sql "select ${id}"
```

In a value, parse holes as expressions with ordinary inference, including nested strings. [Render each value](#rendering-a-value) at its resolved type. Preserve fragment order and separators. Combine static fragments at compile time. A writer may render into bounded storage without creating an intermediate owned string. SQL interpolation carries values as parameters separate from syntax, by the rule for [templates](#templates). See [lexical profiles and expansion contracts][lex].

### Rendering a value

Resolve a [template](#templates) or a [pattern](#text-patterns) first.
For an ordinary text, infer each expression by the
[usual rules](42-inference.md#decision-procedure). A hole demands a
concrete rendering when the text is built. It gives no preference to
one overloaded input, integer width or floating format. Use the resolved
type, including through a transparent alias or a shared read.

| Value | Contribution to the result |
| --- | --- |
| Text | Exactly the bytes of the view, including NUL and line endings |
| `char` | UTF-8 of that scalar, with no quotes or escapes |
| `bool` | `true` or `false` |
| Number | The [digits of its type](15-numeric.md#numbers-in-text) |

Concatenate once in source order. In `"か${'\u{3099}'}"` the
two scalars remain distinct. The result has six bytes and one
[grapheme](49-unicode.md). Never interpret a dollar, brace or
backslash in a contribution as source. Never inspect a hidden
representation. Even valid `bytes` need an explicit decoding.
Reject a type outside the table at its hole. For a new type write
`"${shown x}"` with an ordinary function in scope or supply a template.
Importing a function called `shown` cannot change `"${x}"`.
Calling it explicitly retains its effects, including any allocation.

A call expecting `ref str` can read `"n=${n}"` directly. The anonymous
owner lives by the [ordinary rule](26-destruction.md#loans-of-results-callbacks-and-failures).
It cannot lend its bytes past the enclosing expression. Naming the
owner can keep it live longer. The [stage](../../elaborate/rules.md)
still distinguishes `string` from its `str` view, where a direct call
and a named argument both need `string.view`. See the
[hole cases](../tests/types/text/rendering.lyr) and
[storage cases](../tests/ownership/text/prefix.lyr).

### Templates

A template keeps its fixed text and its holes apart. `template h n` of `env.core.text`
is the type of a text with n holes, each of which holds an h. It is a transparent name
of this product:

```text
(pieces : array (text : ref str, hole : h) n, last : ref str)
```

`pieces[i].text` is the fixed text in front of hole i, `pieces[i].hole` its value and
`last` the text behind the last hole. A library says what its templates hold in the type
of an input, and a caller writes a literal:

```lyren
let env.core.(
  mem.(ref),
  num.(i64, nat, u32),
  text.(str, template),
)
let env.std.sized.(len)

let value := (
  | integer i64
  | words   (ref str)
)

let query := (
  | asked u32
)

let sql : {n : nat} -> template value n -> query :=
  | t -> asked (len t.pieces)

let find : i64 -> query :=
  | id -> sql "select name from people where id = ${integer id}"
```

The function gets the text and the values in their order and never one joined text. A
value that holds `'` or `<` stays a value, so whether it is escaped, sent apart from the
text or refused is the choice of the library and not of each caller.

1. A literal is a template where a template is expected of it. The function in front is
   resolved first, so how a literal reads never selects an overload. Everywhere else a
   literal means what it meant before. The word `template` gives this meaning. No name of
   a library has any for the parser.
2. A literal with k holes has the type `template h k`. Its fixed texts are decoded like
   one text: escapes, framing lines and the indentation of a multiline literal belong to
   the literal and not to a piece. The text between two holes that touch is empty, and so
   is `last` when a hole ends the literal. A raw literal has no holes and is a template
   with none.
3. A hole is an ordinary expression, checked against h where it stands and evaluated once,
   in the order of the text. A literal inside a hole follows the same rules.
4. If the module that declares the type h also declares a function `hole`, each hole is an
   argument of that function. Its [clauses](04-typed-clauses.md#one-lexical-overload-set)
   say which types a hole may have and what becomes of each. The caller imports nothing
   for it, as with the `drop` of a type. A program that wants another conversion writes
   it in the hole.
5. The fixed texts are constants of the program, and a template is a value of a size that
   its type gives. It needs no storage from a provider and no destructor beside those of
   its holes. A function that reads it at once leaves nothing of it at run time.

### Checking fixed text

A library can require a proposition over the decoded fragments as an
[erased implicit argument](10-elaboration.md#inferred-erasure-and-explicit-zero).
For example, this function requires a single byte behind the hole.

```lyren
let env.core.(num.(u32), text.(str, template))

let read : (t : template u32 1) -> {p @ 0 : str.len t.last = 1} -> u32 :=
  | t -> t.pieces[0].hole
```

At a literal, the fixed projections `t.pieces[i].text` and `t.last` are
stable even when a hole has effects. Reduce these projections without
running, copying or moving a hole. Its ordinary evaluation stays in
place. Thus `read "${n}!"` checks for any `n : u32`, while `read "${n}é"`
fails because the last fragment has two bytes.

Resolve the callee before checking the predicate. Use ordinary
[proof search](13-solver.md#automatic-search) and kernel checking.
For a template supplied as data, require evidence about those same
fragments. The number of holes alone cannot supply it. An unresolved
proof rejects the call without selecting another overload or inserting
a runtime test. A dynamic validator can return a checked witness in
its successful branch. See the [template cases](../tests/syntax/literals/templates.lyr).

[lex]: https://github.com/ubugeeei-prod/lyren/issues/77
[loans]: https://github.com/ubugeeei-prod/lyren/issues/4502
[text]: https://github.com/ubugeeei-prod/lyren/issues/4869#issuecomment-8181309863
