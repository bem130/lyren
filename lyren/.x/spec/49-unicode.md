# Unicode algorithms and text positions

[Contents](README.md) · [Text operations](14-data.md#text-operations) ·
[Traversal](43-operations.md#one-traversal-protocol)

A program can ask for the first byte, the first scalar or the first extended
grapheme cluster of the same view. Each question has one unit and one answer.
For example, the first cluster of `"か\u{3099}🍵"` spans bytes [0,6), the first
scalar spans [0,3), and the first byte is E3. An editor can put a diagnostic
on the mark alone. A command that deletes the preceding cluster at byte 6
removes the base and the mark together.

These rules apply to the full language under [Unicode 17.0.0](03-syntax.md).
The [library stages](../tests/operations/README.md#text-operations) have their
own observations. Use the same pinned data in the checker, constant evaluator,
runtime, editor and generated code. A profile fixes the property tables, rule
versions and any tailoring. Include their identities in specialized code,
persistent indexes and evidence that uses them. A change invalidates dependent
results. A byte comparison needs no Unicode table.

## Positions belong to a view

Use ordinary [dependent arguments](10-elaboration.md#runtime-indices) and
[borrowed views](10-elaboration.md#borrowed-views). The following are judgments
about library values, with no new syntax.

| Quantity | Meaning | Can end a text slice? |
| --- | --- | --- |
| Byte offset | Gap before a byte or after the last byte, relative to this view | With scalar boundary evidence |
| Scalar position | Byte offset with evidence of a UTF-8 boundary | Yes |
| Cluster position | Scalar position with evidence of a break under this traversal's profile and origin | Yes |
| Ordinal | Number of emitted items preceding a position | After locating that position |
| UTF-16 offset | Number of code units in a prefix, possibly inside a pair | After exact conversion |
| Terminal column or glyph position | Result of a particular layout | Only through a source mapping |

An addressable byte offset has type `index`. The library binds each checked
position to a unit, a view with its live revision and a byte offset. Include
the profile and traversal origin for a segmentation decision. Keep these
dependencies in a cursor, an exported signature or the evidence at the use.
A cursor that retains the view also retains its loan. A naked number can
outlive the loan but loses the right to index it. An erased proof keeps
neither a buffer nor a runtime revision counter alive.

Validate untrusted offsets before constructing a position. Validate both
positions of a range against the same view and require their order. The end
is a valid position but has no next item. A successful step advances strictly
and returns the original half-open span. A proof for a stronger boundary
can discharge a weaker one. Never infer the reverse from a matching number.
A plain [slice](14-data.md#views-and-evidence) may split a cluster. A
cluster-preserving edit needs two cluster positions in its input. Its output
can have new breaks on either side of the splice.

For the view `"a🍵e\u{301}"` the four coordinate systems are:

| Gap | Byte | UTF-16 | Scalars before | Cluster boundary |
| --- | ---: | ---: | ---: | --- |
| Start | 0 | 0 | 0 | yes |
| After a | 1 | 1 | 1 | yes |
| After the cup | 5 | 3 | 2 | yes |
| After e | 6 | 4 | 3 | no |
| End | 8 | 5 | 4 | yes |

Use the [UTF-16 projection](../../std/next/text/utf16.lyr) with target-sized
indices. `place_of 2` here gives `inside 1`, `place_of 3` gives `at_offset 5`
and `place_of 6` gives `past_end`. An exact conversion back from byte 5 gives
3. The first byte of a split scalar is a diagnostic location only. Reject
an edit there if its requested coordinate was inside a scalar. This projection
never rounds, clamps or changes units implicitly. An
[incoming document change](32-toolchain.md#incremental-document-changes)
first resolves a line and a column under its protocol. It then needs an
exact position in the [source revision](03-syntax.md#tokens-and-source-spans)
to which that change applies.

## Decoding and recovery

The strict entry point is [str.from_utf8](14-data.md#operations-of-the-prelude).
Its success borrows the entire original region. It never repairs, drops a BOM,
changes a line ending or publishes a valid prefix on failure. Streaming
validation has a separate contract. It can deliver completed scalars before
a later error and must never label an unchecked suffix valid.

1. Start at byte zero. Retain the origin and the longest unfinished prefix
   of a possible scalar across feeds. Distinguish an empty feed from final
   input. For a stream with no addressable global length use a chunk identity
   and checked local offset or an exact count with its storage accounted for.
2. Reject the first impossible sequence as soon as it is impossible, at
   its starting offset. Enforce the second-byte restrictions of E0, ED, F0
   and F4 as well as continuation shape. Only a proper unfinished prefix
   may wait. Closing with one left fails at its start.
3. A separate, explicitly lossy decoder emits one U+FFFD per
   [maximal subpart](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/).
   Consume the longest prefix there that could start a valid scalar, or
   one code unit if none could. Reprocess the first unit outside that span.
   Preserve a genuine U+FFFD. For diagnostics keep the original source span
   of a substitution distinct from the bytes encoding its replacement.
4. UTF-16 decoding pairs a high surrogate with the immediately following
   low surrogate. Carry a trailing high surrogate until the next unit or
   close. Strict decoding reports the first unpaired unit in UTF-16 units.
   Lossy decoding replaces each unpaired unit separately. Isolated surrogates
   from a host string must stay in a raw unit sequence until that choice.
   A protocol that needs a lossless round trip must keep the original units.

| Input octets, in hex | Strict result | Lossy scalars, in hex |
| --- | --- | --- |
| 41 E2 82 42 | error at 1 | 0041 FFFD 0042 |
| E0 80 80 | error at 0 | FFFD FFFD FFFD |
| F0 9F 8D at close | error at 0 | FFFD |
| F0 9F 8D B5 | success | 1F375 |
| EF BF BD 80 | error at 3 | FFFD FFFD |

For a fixed policy the output, first error and source spans are invariant
under every partition, including one byte per feed. A consumer that stops
does not request the rest. Whole-input validation is a different operation.
Never join discontiguous storage into one borrowed view by changing its length.

### Lossless input and foreign text

Tools that must reproduce arbitrary input can scan a sum of `char` and
one original `u8`. Take the next valid scalar if present. Otherwise
emit the first damaged byte and resume at its successor. For streaming
input wait for a possible scalar as above. In `E2 82 42` the first two
items are separate bytes, followed by the scalar B. The lossy decoder
instead gives one replacement followed by B. UTF-8 encoding each scalar
and copying each raw byte restores the exact input, including a genuine
encoded U+FFFD. Keep the tags even when rendering both as the same mark.
The [glob scanner](../../std/next/text.md#globs) represents byte tags
by integers above U+10FFFF. These are private to that domain. A program
cannot convert such a tag to `char` or insert it into a valid text.

At a [foreign call](35-abi.md#borrowed-results), establish the unit,
readable extent, initialization and lifetime before looking at contents.
Validation needs a stable region for the entire loan. A foreign writer
that can change the input after the check requires synchronization or
an independent snapshot. A zero terminator proves neither an extent
nor an encoding. For a bounded C input find the first zero within the
readable extent, refuse if absent, then validate the prefix. For output
reject an interior zero and account for the extra byte before writing.
A length-delimited span keeps every zero. For serialized UTF-16, select
byte order in the protocol and handle an odd trailing byte as a framing
error before interpreting it as a code unit.

## Segmentation, edits and parallel work

A fresh view starts a new [default extended traversal](14-data.md#traversal-and-chunking).
A storage fragment inside one traversal continues its incoming state.
The [Unicode rules](https://www.unicode.org/reports/tr29/tr29-47.html)
apply in their stated order. Evaluate a candidate break before consuming its
right scalar. Keep the lookahead for the next step. A terminal break closes
the last cluster once. Empty input has one position and zero emissions.

A segmentation summary for a scalar-aligned piece P is a transition on
**incoming state**. For any reachable state q, let P(q) give the outgoing
state and the ordered breaks before scalars of P, relative to P. It does
not include an artificial end break. For adjacent P and Q:

1. Compute (r, A) = P(q) and (s, B) = Q(r).
2. Return s and A followed by each offset of B advanced by the byte length
   of P. Use checked addition. For counting, add the two break counts.
3. The empty piece is the identity. Supply start state and finalize exactly
   once at the outside. This composition is associative because both
   parenthesizations visit the same scalars with the same incoming states.

An implementation may store only the state change and counts, then descend
a tree to locate a position. It may recompute instead. The state must distinguish
all suffixes that can affect the next decision, including the previous break
class, regional-indicator parity, pictograph with extenders before a joiner,
and Indic consonant and linker context. Preserve independent properties of
the same scalar. Never replace this state with a fixed lookbehind in bytes.
A raw chunk that cuts a scalar must pass through the decoder first.

For three consecutive regional indicators, the parent groups the first two.
The subview starting at the second groups the last two. Byte rebasing preserves
scalar boundaries here but does not prove the parent's cluster boundaries.
After an edit, reuse a suffix's break decisions only with unchanged contents
and equivalent incoming state under the same profile. Reuse a transition
by applying it to the **new** state. Inserting one indicator can change breaks
to the end of a run. The same rule governs reverse traversal and random access.

Contiguous `chars` and `graphemes` require no per-item allocation. Sequential
traversal takes linear work in the bytes consumed with bounded decoder and
break state. Retaining a whole cluster from a recycling stream may require
unbounded storage. Use borrowed fragments with an explicit final marker,
a stable source, or a fallible collector. Do not silently cut a long cluster.
[Word segments](#default-word-segments) use their own UAX 29 rules.
A word boundary alone does not classify an item as a word.

## Transformations and equivalence

The exact, canonical and caseless relations have separate operation identities.
Select one explicitly for comparison and for keys. Hash equal keys alike
under that same relation. None of the coarser relations proves identical
storage, a shared position or a Path between the original texts.

| Relation | Compare | Example |
| --- | --- | --- |
| Exact | Original octets | Precomposed é differs from e plus acute |
| Canonical | NFC on both sides | Those two spellings agree, fullwidth A still differs from A |
| Default caseless | Full default Unicode case fold on both sides | Straße agrees with STRASSE |
| Canonical caseless | NFD, full default fold, then NFD on both sides | É agrees with e plus acute |

Use [Unicode 17, chapter 3](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/),
especially D144 and D145. A full mapping can expand. Default lowercase uses
context, including final sigma. A scalar-to-scalar operation must name a
simple mapping. A locale tailoring such as Turkic case mapping is an explicit
argument and part of the identity. No process locale, implicit compatibility
normalization or identifier folding.

[Normalization](https://www.unicode.org/reports/tr15/tr15-57.html) applies
to the logical sequence. A scalar-aligned substring of a proved normalized
text retains that form. Two adjacent NFC pieces need a proof at the join
before the concatenation can claim NFC. Even two starters may compose, as
U+1100 followed by U+1161 does. Retain enough uncommitted input to reorder
marks and complete composition or revisit stable input. A streaming sink
can publish only a prefix unchanged by every possible continuation. Where
scratch is bounded, expose refusal before losing pending input. Inserting a
joiner to enforce a length bound changes the text and requires an explicit
transformation. A source map across a rewrite records contributing spans,
which may be disjoint, reordered or shared by several outputs.

## Normalized views

For a successful [`nfc` or `nfc_in`](14-data.md#comparison-and-normalization)
on s, let t be the bytes shown by `as_str` on its result. Under the same
Unicode profile, `is_nfc t` and `canonical_equal s t` must both hold.
The first alone admits an unrelated text. The second alone admits the
original decomposed spelling. Together they determine the output bytes.
Normalizing t again borrows it and requests no storage.

In the full profile `normalized` has a [public identity and private
construction](18-interfaces.md#loading-and-coherence). Only a checked
operation of the defining module may package either representation.
An import of the type gives no client access to the constructors, even
through an alias. A borrowed value such as `"か\u{3099}"` is valid UTF-8.
Copying it into an owner still gives no evidence of NFC.

* The borrowed alternative keeps the original loan. The rewritten
  alternative owns its result and keeps the provider's release duty.
  Moving the result transfers those obligations. Until the alternative
  is known, allow for both. A possible source loan prevents escape past
  the source, and a possible owner prevents implicit copying.
* `as_str` borrows the result. Its view can live only as long as that
  loan and the backing it uses. To keep independent bytes, use
  [`str.of`](14-data.md#literal-ownership) while the loan is live.
* Evidence concerns exactly those bytes under that profile. Preserve it
  through a checked move. Recheck after an edit or profile change unless
  a proof establishes the new fact. Erase the proof after checking.
  No second scan is required to project a trusted value.

The [current library](../../std/next/text.md#one-spelling-for-each-text)
exposes `unchanged` and `rewritten`. Neither tag certifies input from
an arbitrary stage caller. Validate such input before relying on NFC.
The [cases](../tests/types/text/normalized.lyr) separate the observed
tags and lifetimes from the required refusals of direct construction.

## Searching the original text

The [text operations](14-data.md#text-operations) use exact matching.
In a view of n bytes and a needle of m bytes, a hit at i requires
i ≤ n, m ≤ n − i and equal octets in the range [i, i + m). For an
empty needle restrict i to scalar boundaries. For a nonempty needle
the first byte of a valid encoding cannot be a continuation. Matching
all its bytes also ends at a scalar boundary. The search therefore
supplies range evidence without rescanning either prefix. It supplies
no cluster evidence. In `"か\u{3099}が"`, the mark occurs at 3 and
`"が"` first occurs at 6.

| Operation under `env.std.str` | Selection | Empty needle |
| --- | --- | --- |
| `find`, `find_last` | Least or greatest hit as `option index` | `some 0`, `some n` |
| `cut`, `cut_last` | Prefix and suffix around that hit | Split at 0 or n |
| `count` | Number of non-overlapping hits as `nat` | Zero |
| `split` | Iterator of borrowed fields between non-overlapping hits | One field, the whole view |
| `replace` | Owned text with each selected hit replaced once | An independent copy |

Take the needle first, then the replacement for `replace`, then the
source. All inputs are shared text loans. Start repeated matching at
zero, choose the least remaining hit and resume at its end. Never
search the replacement. Preserve empty fields, including both ends.
Thus `cut_last "aa" "aaa"` splits after the first a, whereas `split`
gives an empty field then a. A suspended search keeps both inputs live.
A yielded field borrows only the source. Closing early needs no scan of
the remaining fields.

There are at most n selected hits. The count needs no dynamic digits.
The field count can be n + 1 even when this exceeds `index`. Represent
the final pending field separately or use wider arithmetic. Never
increment the endpoint past n. The [owner rule](14-data.md#literal-ownership)
applies to `replace`, including a checked output size, one request for
a nonempty result and `alloc, fail oom`. A sizing pass over stable
inputs is allowed. A streaming writer has its own partial-output contract.

For contiguous views require worst-case O(n + m) work and constant
auxiliary words for a first or last hit and for a complete scan of
non-overlapping hits, excluding output and consumer work. Reuse needle
preparation across steps. [Two-way matching](https://igm.univ-mlv.fr/~mac/Articles-PDF/CP-1991-jacm.pdf)
is one implementation. Vectorized filters must bound the work spent
verifying candidates even on long periodic prefixes. No allocation or
Unicode table is needed for these searches. The [stage implementation](../../std/next/text.lyr)
uses bounded comparisons for short needles and
[two-way matching](../../std/next/text/search.lyr) for longer ones.
The [matching cases](../tests/operations/unicode/matching.lyr)
check answers independently of this cost bound.

A transformed match lives in the transformed sequence. For example,
full folding expands ß to two s scalars. Selecting only one of those
scalars does not select half of ß in the original. A replacement in
the source needs checked original boundaries and a complete contiguous
selection of contributions, with no contribution shared with an
unselected output. Otherwise report an inexact mapping. A highlighting
operation may instead return all contributing spans.

For a [regular expression](50-regex.md#what-a-hit-proves), ordered
boundaries permit a slice. Resuming the search also needs evidence that
this expression selected the whole match in this view.

## Lines and their endings

A filter often wants just the body of a line. A formatter also needs to
know whether it ended, and which bytes to write back. Both use the same
[pull protocol](43-operations.md#one-traversal-protocol) under `env.std.str`.

| Operation | Inputs | Emissions |
| --- | --- | --- |
| `lines` | `ref str` | `ref str` for each body, including an empty one |
| `line_spans` | `line_endings`, `ref str` | One `line_span` per record, borrowing that source |

`lines t` has exactly the observations of
`line_spans lf_crlf t |> map .body`. The other policies are explicit
values of `line_endings`. Choose the first ending in the remaining view.
At the same position take the longest one.

| Policy | Endings |
| --- | --- |
| `lf_crlf` | LF (U+000A) and CR LF (U+000D U+000A) |
| `editor` | Those two and a single CR |
| `mandatory` | Those three and VT (U+000B), FF (U+000C), NEL (U+0085), LS (U+2028) and PS (U+2029) |

The last row takes the explicit hard breaks of
[UAX 14, LB4 and LB5](https://www.unicode.org/reports/tr14/tr14-55.html#LB4).
Soft opportunities and the end-of-text rule add no separators. The
choice never depends on the host, whitespace classification, layout
or the lexer. Preserve every other scalar, including NUL and U+FEFF.

### The span invariant

Start at byte zero. A `line_span` exposes three view-relative `index`
fields `start`, `stop` and `next` and two shared text views `body` and
`ending`. The defining module supplies [range evidence](14-data.md#views-and-evidence)
for the same input, revision, policy and traversal origin.

1. At `start = n`, the byte length, finish without emitting.
2. If there is an ending, `stop` is its first byte and `next` the gap
   after it. Otherwise set both to n. Emit the record once and resume
   at `next`.
3. The fields satisfy `start ≤ stop ≤ next ≤ n` and `start < next`.
   All three are scalar boundaries. The body is exactly [start, stop)
   and the ending [stop, next). Only an unterminated last record has
   an empty ending. Its body is nonempty.

The span carries the source loan through both fields, even for an empty
slice. Spans may coexist across pulls. A client can use the established
ranges on the original view without further scans. Copying a number or
constructing a tuple with the same fields cannot certify another range.
An implementation may derive offsets from lengths or erase unused fields.

Consecutive spans touch. Writing each body followed by its ending
reproduces every byte exactly once. Projecting just bodies loses that
information. `split "\n"` also keeps a final field and leaves CR in place.

| Input | Bodies under `lf_crlf` | Endings in order |
| --- | --- | --- |
| `""` | none | none |
| `"\n"` | `""` | `"\n"` |
| `"a\n\n"` | `"a"`, `""` | `"\n"`, `"\n"` |
| `"a\r"` | `"a\r"` | `""` |
| `"\r\r\n"` | `"\r"` | `"\r\n"` |
| `"🍵\r\n\nx\r"` | `"🍵"`, `""`, `"x\r"` | `"\r\n"`, `"\n"`, `""` |

The last example gives (0,4,6), (6,6,7), (7,9,9). Under `editor` the
last span becomes (7,8,9). The [document](32-toolchain.md#incremental-document-changes)
then has a fourth addressable row at byte 9. Its row starts are zero
and the `next` of every **terminated** span. Even an empty document has
one such row. Count rows in exact arithmetic since n + 1 may exceed
`index`. No editor column identifies the gap inside CR LF. A fresh view
starting at that LF treats it as its own ending.

### Blocks, counting and stopping

On contiguous text, require linear work in the bytes traversed, constant
auxiliary words and no allocation. Each record consumes at least one byte,
so [count](43-operations.md#traversal) fits the source bound. For `lf_crlf`
one can search for LF by octet and inspect its predecessor only when
it lies in the current record. No UTF-8 continuation can equal LF.
Keep vector reads within the loan.

For a scalar-aligned block retain emptiness, first and last scalar and
the number of endings, excluding any unterminated tail. Combine adjacent
nonempty blocks by keeping the outer scalars and adding counts. At a
CR | LF join subtract one for `editor` and `mandatory`. For `lf_crlf`
the LF already counts once, but the ending starts one byte earlier.
Empty blocks are identities. Each adjacent pair contributes its correction
exactly once in either association. Finalize only the complete traversal,
adding one record for nonempty input whose last scalar does not end a
line under this policy. This summary supports parallel counts and reuse
of unchanged blocks after edits. Recompute spans crossing a changed join.

Pull in source order. A consumer that stops observes no later callback,
error or request for more input. A fused fold must pass the same view
once for each emission, including the final suffix. Partial application,
a mutable capture or a previous pattern match cannot change the argument
of a [later call](../tests/operations/unicode/line_callbacks.lyr).

### A reader that reuses storage

Within one traversal, an empty feed does nothing. Carry split encodings
through the [decoder](#decoding-and-recovery) and defer a trailing CR
until the next scalar or close. At close a pending CR is data under
`lf_crlf` and an ending under the other policies. A block boundary cannot
supply that decision.

The [scanner](../../std/next/scan.md) uses the default policy. It can
locate LF in raw bytes before validating the complete candidate. Apply
these rules to `line more s` and to each step of its `lines` fold.

* Deliver the first complete record before requesting more. A read may
  already have buffered later bytes. Validate the body strictly before
  lending it. For malformed input consume just that record including
  its ending, return `err no_text` and leave the next one available.
  `until 10` instead lends the raw bytes before LF, including any CR.
* A failed read returns its error and preserves the unfinished input for
  retry. A successful zero-byte read closes the current input. Deliver
  a pending nonempty suffix once, otherwise return `ok none`. A later
  call may poll again. Thus `"x\r"`, close, `"\n"` gives two bodies
  `"x\r"` and `""`. Without the close there is just `"x"`. A completed
  iterator stays done.
* End the [step loan](43-operations.md#retaining-an-item) before reusing
  storage. Retaining text across a refill needs independent backing.
  Stop the fold on failure, preserving earlier effects. Never deliver a
  truncated record on exhaustion of storage.
* For a successful finite scan use linear work and reusable space bounded
  by the longest record plus the read buffer. Charge growth and report
  allocation failure. No fixed buffer size bounds a logical line.

The [stage](../../std/next/text.md) currently strips one CR even at
end of input. Preserving it in the full profile is an observable change.
Migrate the [text and diagnostic views](../tests/operations/unicode/lines.lyr)
and the [scanner](../tests/operations/unicode/line_scan.lyr) together.
Check the [span cases](../tests/operations/unicode/line_views.lyr)
independently of agreement between the two folds.

## Fields, trimming and word boundaries

Protocol fields, Unicode whitespace and the places a cursor can stop
between words answer different questions. For example, U+202F NARROW
NO-BREAK SPACE has both `White_Space` and the word break property
`ExtendNumLet`. In `"a\u{202f}b"` it separates Unicode whitespace fields
but joins the letters in a single default word segment.

| Input | `words` | `fields_by space` | `word_segments` |
| --- | --- | --- | --- |
| `""` | none | none | none |
| `"  "` | none | none | `"  "` |
| `"a\u{a0}b"` | `"a\u{a0}b"` | `"a"`, `"b"` | `"a"`, `"\u{a0}"`, `"b"` |
| `"can't 3.14!"` | `"can't"`, `"3.14!"` | `"can't"`, `"3.14!"` | `"can't"`, `" "`, `"3.14"`, `"!"` |
| `"日本"` | `"日本"` | `"日本"` | `"日"`, `"本"` |

### Scalar separators

Use two ordinary predicates under `env.std.char`. `ascii_space` recognizes
U+0009 through U+000D and U+0020, exactly the six blanks of the
[current text library](../../std/next/text.md#signatures-and-laws).
`space` recognizes the 25 scalars with
[White_Space in Unicode 17](https://www.unicode.org/Public/17.0.0/ucd/PropList.txt).
Both return false for U+0000, U+180E, U+200B and U+FEFF. Neither consults a
locale. A grammar can supply its own predicate, for instance one that
accepts only space and tab. No change to source layout or regex classes
follows from these names.

The following operations live under `env.std.str`. Give the predicate p first
and the borrowed text t last. Require a reusable, total, pure `char -> bool`
whose captures stay live through its last use. A scalar separates fields
exactly when p returns true. The default spellings fix `ascii_space`.
An emitted view borrows only t and may survive the next pull.

| Operation | Result | Default spelling |
| --- | --- | --- |
| `fields_by p t` | `iter (ref str)` of maximal nonempty runs on which p is false | `words t` |
| `trim_start_by p t` | `ref str` after the longest prefix satisfying p | `trim_start t` |
| `trim_end_by p t` | `ref str` before the longest suffix satisfying p | `trim_end t` |
| `trim_bounds p t` | Pair of `index` values with ordered scalar boundary evidence for t | |
| `trim_by p t` | `ref str` at precisely those bounds | `trim t` |

For fields, skip separators, take one run and repeat. A run is emitted
once, in order. No empty field is produced even at the ends. In contrast
[split](#searching-the-original-text) on `","` gives five fields for
`",a,,b,"`. A predicate selecting commas gives two. Each separator is a
scalar, so removing a space before U+0301 may leave the mark at the
start of a field. These cuts promise no grapheme evidence.

For trimming, let i be the byte offset of the first nonseparator and j
the gap just after the last one. If none exists, set **both to the byte
length n**. The pair from `trim_bounds p t` discharges `slice_at i j t`, subject
to the [same view and revision](14-data.md#views-and-evidence). It proves
nothing for a different view. The trimmed interval is the smallest one
covering every field when any exist. It keeps all intervening separators.

In source coordinates `trim_by p t` equals trimming the start first and
then the end. For separators alone, trimming only the end gives [0,0).
Trimming only the start or both ends gives [n,n). Reversing the
order preserves byte equality but can change the gap. For instance,
`trim_bounds space " \u{a0}\u{3000}"` gives (6,6). The same input under
`ascii_space` gives (1,6). Rebase results to the supplied view, never to
the start of its allocation.

### Counting and reading fields

For a full scan of a contiguous view require linear work and constant
auxiliary words apart from p and the consumer. No allocation by the
traversal. Trimming may scan from both ends, decoding at most four octets
for a reverse scalar step. An ASCII separator can be tested directly on
octets. A non-ASCII octet alone cannot decide `space`. Bound every vector
load by the view. An early stop never invokes a later consumer step.

Count the starts of nonseparator runs. Each emission consumes at least one
byte, so every prefix count fits the [source bound](43-operations.md#traversal).
To combine two nonempty scalar-aligned blocks under the same predicate,
add counts and subtract one exactly when both adjacent scalars are
nonseparators. Keep the first and last classifications of the result.
Empty blocks are identities. Every join of two nonempty neighbors contributes
once under either association. Merge the crossing run when emitting spans.
A cut inside UTF-8 first needs the [decoder](#decoding-and-recovery).

The [scanner](../../std/next/scan.md) has a byte protocol for `word`.
Skip leading ASCII blanks. Consume one maximal nonblank byte run and
**one** following blank if present. Leave all subsequent bytes unread,
including further blanks. Thus on `"a\r\nb"` a word read gives `"a"`,
a line read gives `""` for the LF and another word read gives `"b"` at
close. Reading a line first consumes the entire CR LF. Both start from
the current cursor. The kind of the next read cannot alter the last one.

An unfinished run survives a failed read, including a partial encoding.
Skipped leading blanks stay consumed. At a successful zero-byte read emit
the remaining run once, or give `ok none` if no run remains. Validate the
whole run strictly. For malformed UTF-8 give `err no_text` after the same
consumption, with no partial word. Follow the [line reader](#a-reader-that-reuses-storage)
for later polls, step loans and storage, charging the longest run in
place of the longest line. No need to buffer an entire run of blanks.

### Default word segments

`word_segments t` emits every nonempty interval between successive
[default word boundaries of UAX 29](https://www.unicode.org/reports/tr29/tr29-47.html#Word_Boundaries)
as an `iter (ref str)`. Apply the rules in order, without tailoring,
using the pinned [Word_Break](https://www.unicode.org/Public/17.0.0/ucd/auxiliary/WordBreakProperty.txt)
and extended pictographic properties. Keep punctuation, spaces, controls
and all ignored scalars in their original spans. Concatenation restores t.
Segment count measures these intervals. Dictionary segmentation, title
casing and selecting only lexical words need their own rules.

Carry unresolved boundaries across blocks. In `"a.\u{301}b"` the final
letter keeps the entire text together. Replacing it by `"!"` gives
`"a"`, `".\u{301}"` and `"!"`. An arbitrarily long run of ignored marks
can separate the dot and the deciding scalar. Record the pending offset
and sufficient context, including regional indicator parity. Resolve it
before publishing later breaks. A block summary that stores only its
internal break count cannot decide this join. After an edit recheck
pending breaks to its left as well as affected suffixes.

On a stable contiguous view require linear total work and constant
auxiliary words, without allocation or repeated scans of a growing prefix.
A reader recycling its storage must retain unresolved bytes or use a
fallible collector. Finalize at end of input only. Check all pinned
[WordBreakTest](https://www.unicode.org/Public/17.0.0/ucd/auxiliary/WordBreakTest.txt)
boundaries, including the gaps that do **not** break. Compare arbitrary
partitions, early stops and fresh subviews to whole-view results for
their respective origins. The [small cases](../tests/operations/unicode/word_views.lyr)
are independent of this suite.

## Layout and cost

Keep spans in logical order through [bidirectional layout](https://www.unicode.org/reports/tr9/tr9-51.html).
A [line break opportunity](https://www.unicode.org/reports/tr14/tr14-55.html)
is distinct from choosing where to wrap a shaped line. Terminal width depends
on an explicit policy, including ambiguous width, emoji, controls and tab
stops with their starting column. [East Asian Width](https://www.unicode.org/reports/tr11/tr11-44.html)
alone cannot select it. A UI hit test supplies its own mapping and affinity
at ambiguous positions.

Byte length, checking a scalar boundary of an already valid view and taking
a proved range require constant time and no allocation. Finding the nth
cluster has no such guarantee without an index. Charge the construction,
revision and storage of any optional index. A validated ASCII block contributes
its byte length to the scalar count. For clusters carry state across the
block, including CR at the end before LF, and account for the following
non-ASCII scalar. Never read beyond a loan, even in a masked vector tail.
A fast validator must return the same first invalid sequence as the scalar
one. Use the same observations with and without vectorization or fusion.

## Acceptance

Compare byte, scalar, UTF-16 and cluster boundaries independently. Include
all single cuts and all partitions of the short examples above, with empty
feeds, close and early stop. Split CR/LF, a consonant and its linker,
a pictograph and its joiner, and an arbitrarily long run of extenders.
Compare left and right association, an edit and a fresh scan, scalar and
vector paths, and malformed input at each side of a block. A cached result
under an earlier revision or profile is a negative control.

[Coordinate cases](../tests/operations/unicode/coordinates.lyr) and
[finite cluster cases](../tests/models.md#grapheme-model) cover parts of
this contract. The [Unicode suites](../../std/text/unicode/README.md)
exercise the current tables. Keep the [full vector requirements](14-data.md#comparison-and-normalization)
and partition checks independent of those results.
