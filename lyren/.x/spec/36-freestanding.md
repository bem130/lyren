# Foreign interoperability and freestanding systems

[35 · External boundaries, profile 1](35-abi.md) · [Contents](README.md) · [37 · Design decisions](37-decisions.md)

## One foreign contract

Each explicit foreign binding has a [contract](35-abi.md#native-signature-agreement).
Module visibility alone never exports a symbol. Generate matching
declarations, layout assertions and a versioned manifest from one
resolved signature. Import only the supported declarative subset of a
header. Require preprocessed declarations with pinned macros and target
when conditional compilation matters. Reject unsupported calling
conventions, bitfields, unchecked flexible arrays and ambiguous packing.
Never execute a header generator implicitly during ordinary builds.

Use flat unmangled C symbols for the common surface. Publish C headers,
Rust declarations, Zig declarations and thin C++ wrappers. Expose the
same signature fingerprint in a sidecar for both directions. It covers
target, convention, symbol bytes, scalar signedness, layout, validity,
borrows, error protocol, callback lifetime and deallocator. Reject known
disagreement before linking. For an untyped external binary require an
explicit unsafe import, not fabricated evidence. Provide object and
archive output without an entry point or automatic initialization.
Keep cross-language LTO optional. A foreign object is opaque unless its
exact IR, target and effect contract are supported.

| Peer | Required boundary |
| --- | --- |
| C | Fixed-width scalars, explicit lengths, C records and opaque handles. Use the exact prototype including void for no arguments. |
| C++ | [C linkage](https://eel.is/c++draft/dcl.link), nonthrowing wrapper, plain trivially copyable standard-layout records. Catch exceptions inside the wrapper or require a nonthrowing implementation. Keep classes, templates, exceptions and standard-library containers behind handles. |
| Zig | [extern struct and C calling convention](https://ziglang.org/documentation/0.15.2/). Translate slices to spans and error unions to the status protocol. No dependency on the default Zig layout. |
| Rust | [repr(C)](https://doc.rust-lang.org/reference/type-layout.html) on every shared aggregate and [extern C](https://doc.rust-lang.org/reference/items/external-blocks.html) calls. Keep Vec, trait objects, Rust references and unspecified enum layouts inside Rust. Prevent panic from crossing the boundary. |

A handle is an opaque non-dereferenceable identity outside its owner.
Record ownership transfer at the successful return edge. Retain allocation
origin through release. A callback consists of a typed function and a
context pointer with an explicit borrowed or registered lifetime. Specify
thread affinity, reentrancy, cancellation and quiescence. Reject calls
after revocation. Wait for in-flight calls before freeing the context.
C strings have explicit encoding, accessible length including terminator
and interior-NUL policy. Prefer length-bearing UTF-8 spans.
Zero-copy requires compatible validity, lifetime and aliasing evidence.
Never insert an invisible allocating conversion.

The [peer fixtures](../tests/interop/README.md) cover all four languages.
Require both directions for each supported compiler/target combination.
Test the peer against a reference peer before trusting a Lyren failure.
Do not assume native C++ or Rust ABI compatibility across compilers.

## Header import and peer generation

Profile 1 uses a C17 declaration surface in either direction. Generate
a raw interface first. Attach safety claims only from a checked Lyren
declaration and its reviewed foreign assumptions. A matching header proves
neither the implementation nor its memory behavior. These are requirements
for the generator. The current peer fixtures are independent reference code.

### Build inputs

Use ordinary [build actions](33-build.md) for two operations. Import
takes a declaration snapshot, a named target profile, a selection of C
symbols and optional checked bindings. It produces a Lyren module and a
manifest. Generation takes checked bindings, a profile and a set of peer
languages and produces declarations, layout checks and the same manifest.
No source directive, global search path or automatic scan of public
declarations selects foreign code.

A snapshot contains declarations after preprocessing, the target data
model, active layout options and resolved typedef definitions. Treat a
trusted target's fixed-width typedefs as predefined only when the snapshot
records that choice. If preprocessing is needed, use a separate explicit
action with a pinned tool, target, language mode, ordered include paths,
macro definitions and undefinitions, and all transitive file contents.
The importer never runs a compiler, loads a library or probes the host.
Reject a remaining directive or an unknown packing state. Do not drop
an attribute just because it changes no size on the build machine.

### C declaration subset

Parse declarations before selecting symbols. Follow typedefs and the
transitive closure of selected prototypes. Reject malformed input and
conflicting redeclarations. Require exactly one compatible declaration
identity per selected name. Report unsupported reachable declarations
at the originating token with the selection path. An unrelated valid
declaration outside the closure requires no binding. A missing requested
symbol or a refused dependency fails the whole action.

| C declaration | Raw Lyren surface |
| --- | --- |
| Prototype with (void), void return | Unit input, unit result respectively |
| Exact 8, 16, 32 or 64 bit integer | Same width and signedness on that target |
| float or double | f32 or f64 only with the required format and calling class |
| Pointer to const T, pointer to writable T | ptr T, ptr_mut T respectively |
| Pointer to an incomplete record | Pointer to an opaque identity scoped to the header family |
| Complete tagged or typedef-named struct | Explicit layout c with certified field offsets, size and alignment |
| Function pointer | Matching code entry when representable with that convention |

Resolve C parameter adjustments before lowering. A parameter written as
an array gives a pointer, never an inferred length. Ignore top-level
parameter const for prototype identity. Preserve pointee qualifiers at
each depth. Reject unrepresentable qualifications and address spaces.
A pointer to void uses an opaque data identity, with no inferred stride.
Recursive records may recur through pointers. Reject incomplete by-value
fields, variadics, unspecified parameter lists such as C17 f(), bitfields,
unions, flexible arrays, unsupported field arrays, vector extensions,
volatile or atomic access, and unsupported scalar representations.
Use a separate C adapter for these. A function-like macro or inline body
is not a linkable declaration. No default enum width or plain char
signedness is guessed.

For example, given the native profile and fixed-width typedefs,

```c
uint32_t ly_scan(const uint8_t *data, uint64_t len);
```

the raw declaration has the following form.

```lyren
let env.core.(num.(u8, u32, u64), ptr.(ptr, unsafe))

let ly_scan : ptr u8 -> u64 -> u32 / unsafe := foreign (
  symbol     := "ly_scan",
  target     := "x86_64-linux-none",
  convention := "sysv64",
  failure    := "infallible",
)
```

All header-only imports require unsafe, even those taking only numbers.
The direct result policy describes the wire return. It says nothing about
whether the number encodes a domain error. Never infer purity, absence
of retention, disjointness, null termination, ownership, element count,
callback lifetime or a status protocol from names, const or adjacent
arguments. In particular, C restrict is an obligation, not evidence.
Require an explicit adapter for obligations the raw type cannot express.
An unknown calling convention or layout cannot be rescued by unsafe.

### Checked adapters

Use the [native contract](35-abi.md#native-signature-agreement) as the
only source for richer bindings. For ly_scan, a shared byte span is
possible when the peer borrows exactly that range for the call, retains
nothing and honors the remaining contract. Check the expanded prototype
against the declaration and keep the assumptions in the trust report.
Emit one binding for the symbol, never a conflicting raw second import.
Changing length units, loan origins, release duties or callback admission
requires a new contract check even for an unchanged object file.

For each Lyren export emit a peer import. For each Lyren import emit a
provider declaration or a typed wrapper calling an explicitly supplied
implementation. Never synthesize a successful stub or export an empty
body. Keep the spelling of every external symbol. Require an explicit
local rename for an unrepresentable or colliding source identifier.
Check every public record's size, alignment and each field offset.
Use the [peer fixtures](../tests/interop/README.md) for the language versions.
The [header cases](../tests/abi/link/headers.lyr) specify raw import results.
The [status and view pairs](../tests/interop/status.md) check the wire surface.

| Peer | Consumer and provider rules |
| --- | --- |
| C17 | Emit guarded prototypes and definitions in separate units. Use exact target types. |
| C++20 | Share the C header under C linkage. Use noexcept adapters. Refuse a throwing path without a specified local translation. |
| Rust 2024 | Use unsafe extern C imports, explicit export names, raw pointers and repr(C) records. Keep unsafe calls inside explicit unsafe blocks. |
| Zig 0.15.2 | Use extern declarations, exported C entry points and extern structs. Preserve nullable addresses. |

Preserve C null on an empty span until the checked conversion. Never
construct a Rust reference or Zig nonnull pointer from it. Keep outputs
uninitialized until success. Pass a status code through unchanged.
A returned loan requires a representable lifetime and the owner's
continued validity. An owning wrapper must prevent copies and run the
matching release exactly once. If a peer cannot enforce a duty, expose
only the raw boundary and document the duty. Refuse a requested safe
wrapper that cannot establish it. Do not silently allocate, copy a buffer,
add an exception runtime or require libc.

### Determinism and round trips

Emit declarations by dependency order, forward-declaring opaque tags.
Break independent ties by unsigned external name bytes. Preserve field
order and parameter order. Use stable local names for unnamed parameters.
Separate source locations and build keys from interface identity. Include
the snapshot, tool identities, selection, checked contracts and generation
options in the build key. Publish outputs atomically after validation.
A failed regeneration cannot leave a mixture of old and new files.

Reimporting a generated C header under the same target must reproduce
the call layout. Recover the full contract only with matching reviewed
evidence. A header alone always returns to the raw surface. Compare the
resolved contract per symbol, independent of import direction. Reject
stale evidence before linking. Neither a matching fingerprint nor a round
trip can prove a foreign implementation safe.

## Registered callbacks

Use an ordinary linear owner for a live registration. A synchronous
[callback loan](35-abi.md#foreign-target-arms-and-callback-loans) has
no such owner. It cannot escape, even when the caller ignores the result.
An adapter for a retaining API must explicitly establish all of these facts.

1. Before publication, reserve stable storage for the context and admission
   state. Keep the code image live. The owner retains the captures and
   their regions, the registration identity and the right to revoke it.
   Pin an address before sharing it. A moving owner must leave that address
   stable. Require a named storage provider for any dynamic allocation.
2. A call may arrive during registration. Either require a peer guarantee
   excluding this or finish initialization and open admission first.
   Failed publication must close admission and drain any calls before
   returning the context. A failed attempt cannot leave a usable token.
3. Give admission and revocation a common ordering. A successful admission
   acquires an in-flight hold before reading the context. A later revocation
   waits for that hold. A later admission sees closed and cannot enter.
   Check generation and admission through live storage. Never read a stale
   context to decide whether it is stale. Do not reuse an identity while
   a late invocation could mistake it for the current generation.
4. Retain normal capture checks. Cross-thread transfer requires send evidence.
   Concurrent reads require sync evidence. Exclusive captures require
   serialization that also excludes reentry. A callback cannot block on its
   own completion. It may request revocation and let the owner finish it.
5. Consume the registration on close. Keep the duty live through cancellation
   and asynchronous cleanup. A failed close without proof of quiescence must
   preserve a live owner for retry. After the last invocation and a guarantee
   against new entry, release the context once and end its loans. Reclaim
   admission storage only after the peer also stops reaching it. If the peer
   cannot promise that, require a longer-lived checked gate or reject the
   safe adapter. A generation counter alone cannot extend storage lifetime.

A scope may own and discharge this duty for its caller. A borrowed capture
must remain valid through every possible close path. An unbounded registration
cannot borrow a caller's stack. No implicit heap allocation, reference count
or global callback table is part of the ABI.

## Dynamic linking and plugins

This is a target contract for explicitly hosted native applications.
The loader and its conformance adapter are not implemented by this text.
The [distribution contract](32-toolchain.md#distribution-and-trust) still
applies to the compiler, bootstrap, ordinary executables and libraries.

### Binding time

Choose a provider in the [build graph](33-build.md) for each selected
interface. A plugin is an implementation of an ordinary typed product
of operations. Use the same product for an implementation compiled into
the program. No plugin keyword, global registry or special call syntax.

| Selection | Resolution | Lifetime |
| --- | --- | --- |
| Static, the default | Link reachable definitions | Program |
| Startup | Hosted loader resolves requirements before entry | Program |
| Runtime | Named provider opens an artifact and binds a contract | Owned image |

A static selection can specialize through the product and retain direct
calls. It must introduce no loader dependency, plugin table, version
lookup, guard, reference count or startup action. In particular, linking
one static implementation does not keep its alternatives alive. Audit
the final image with the [size gates](#size-and-linkage-gates). Reject a
reachable dynamic selection in a freestanding profile. A runtime guard
cannot discharge this constraint. Statically excluded arms add no demand.

Startup failure prevents entry. Runtime failure is a value. Never switch
between these modes on failure. A package dependency, a public binding,
a shared filename or a successful build grants no runtime load permission.
Dynamic code is outside conversion, proof checking and ordinary build
evaluation. Wasm component imports retain their [own rules](35-abi.md#webassembly).

### Interface versions

Publish a stable interface identity, a positive major and a nonnegative
minor, each version component a u32. Keep the manifest schema, package
release, interface version and loaded instance distinct. An import records
the identity, required major, minimum minor, target profile and an ordered
product of required slots. Each slot names the exact external symbol,
its platform version when applicable and its
[resolved contract](35-abi.md#native-signature-agreement).

1. Require a supported manifest schema and exact target profile, including
   convention and required processor features. Check interface identity and
   major for equality and the provided minor against the inclusive minimum.
   Compare components numerically. Never infer them from a filename.
2. Resolve every required slot exactly once. Compare the full normalized
   contract, including its loan relation, transfers and failure policy.
   A layout match cannot substitute for this comparison. Ignore extra
   exports for binding. Still check the whole artifact's dependencies and
   capabilities. A missing required slot fails even at a higher minor.
3. Adding an independent export may increase the minor. Removing a promised
   slot or changing its contract requires a new major or an explicit adapter
   that still exports the old contract. Never substitute a changed signature
   under an old slot. Preserve the
   [release obligations](44-packages.md#api-compatibility-and-release-increments)
   for the behavior behind unchanged signatures. A matching version alone
   proves no semantic property.
4. Optional functionality is a separately requested extension product.
   Only absence of that extension gives none. A present but incompatible
   extension is an error. Do not hide malformed declarations, denied
   capabilities or missing dependencies behind optional lookup.

For example, a host requesting codec 2.3 can use 2.4 with the same required
slots. It cannot use 2.2 or 3.0. A 2.4 binary that changes a borrowed result
to an owned result fails even if both machines pass the result in registers.
A single artifact may implement both 2 and 3 through distinct bindings.

### Opening an image

The first hosted profile is Linux x86-64 ELF using the native System V
call layout. Require an exact ELF version for each dynamic import.
Never retry an unversioned name. Bind eagerly to the selected definition.
Verify its origin and version, including transitive resolutions. Hidden
symbols are unavailable. Reject replacement by an unrelated default symbol.
A provider unable to establish the actual binding must refuse it.

Use ordinary operations of an explicitly supplied provider under
`env.std.link`. The following are contracts for library operations.
Provider effects, storage, synchronization and failures remain visible.
Loading has no implicit allocator or system library in core.

* `open` consumes a grant to a specific verified artifact and dependency
  closure. It returns a linear image owner or a typed failure. Validate
  identity, manifest, target, versions, dependencies, allowed imports and
  initialization policy before executing any code. Bind verified bytes to
  the actual mapping. Never verify a path and then reopen it by name.
  No ambient search, fallback provider, implicit constructors, destructors
  or lazy binding. Refuse unsupported relocation or TLS requirements.
* `bind` borrows that owner and resolves the requested product in full.
  Publish it only after all slots pass. Failed lookup exposes no callable
  prefix. Release provisional holdings in reverse acquisition order.
  A failed bind leaves the image with its owner. Require explicit
  initialization after binding. On initialization failure, finish the
  acquired cleanup duties before release.
* `close` consumes the owner on success. A recoverable failure returns
  the remaining owner and its precise phase for retry. A provider unable
  to guarantee safe unloading offers process lifetime only. Never promise
  physical memory reclamation just because a logical close has succeeded.

Distinguish unsupported profile, denied grant, invalid manifest, target
mismatch, version mismatch, missing symbol, contract mismatch, provider
failure and busy. Check in that order where the inputs are available.
Report the first failing requested slot in declaration order. No load or
lookup is retried implicitly. Native code shares the host's authority.
Require a separately isolated provider for untrusted implementations.
A typed grant and a sidecar do not sandbox native code.

### Image loans and replacement

Each successful open introduces a fresh instance identity, even for the
same bytes and address. A binding is an ordinary callable product retaining
a [loan of the image](26-destruction.md#loans-of-results-callbacks-and-failures).
Keep this dependency in partial applications, dictionaries, futures,
registered callbacks and anything whose use or destruction can call into
that image. A plain copied scalar retains no such loan. A view into
caller-owned bytes needs only its declared data loan once the call ends
if no image code, storage or cleanup is needed. A release function in the
plugin keeps the image live even when the bytes belong to another allocator.

A lookup cannot manufacture a process-lifetime [code pointer](35-abi.md#code-pointers).
Reject a close that conflicts with a statically live loan. Erase proved
lifetime checks. Dynamic sharing requires a checked admission gate and
explicit storage for its outstanding duties. Never insert a global counter.

The owner moves from active to draining to shutdown complete to closed.
A statically rejected close never starts retirement. A dynamic busy result
returns the draining owner. Reopening is a fresh acquisition, never a
transition back to active. The state belongs to the instance, not its path.

1. Retire the instance by closing new admission. Serialize this transition
   with acquisition of a call hold. An admitted call keeps its hold through
   completion. Reject stale identities before touching code or context.
2. Drain admitted calls and [registrations](#registered-callbacks), including
   pending work and all release duties. Keep a private cleanup path usable
   while draining. A busy result keeps admission closed. Never wait for the
   current invocation from inside itself. Cancellation cannot discard the
   close duty.
3. Finish explicit shutdown once, then relinquish the mapping and release
   dependencies in reverse order. A retry after a mapping failure must
   not run shutdown again. Never invalidate another live instance.
4. Replacement opens, checks and initializes a new instance independently.
   Publish it and retire the old admission gate in a single ordered step.
   Failure before publication leaves the old provider serving calls.
   Existing work drains on the old instance. Never retarget an old handle,
   vtable, destructor or suspended computation. Moving application state
   requires an explicit checked migration.

See the [reference calculations](../tests/abi/dynamic/models.lyr),
[decision cases](../tests/abi/dynamic/providers.lyr) and the
[ELF peer probe](../tests/interop/dynamic.md).

## Web hosts

The [Wasm profile](35-abi.md#webassembly) fixes both the representation
of a value and the point at which its lender can use it again. Record
the profile, memory grant, host operation signatures and protocol version
in the build inputs. Derive host declarations from that selection.
Requesting JS glue or type declarations cannot change the Wasm bytes.
Fail an unsupported selection before starting guest work. Do not retry a
call under another profile. Its effects may already have happened.

### Synchronous calls

For a [core library](../../build/web/core.md), the public functions of
the final unit are the entry points. Instantiation does not call main.
The default memory is private to the instance and exported to its host.
With `--import-memory`, require unshared `env.memory` of at least the
minimum recorded in `lyren.memory`. Re-export that same memory. The host
must reserve the zeroed guest prefix exclusively for this instance.

A safe adapter checks a slice against one live host region. The regions
are the exact byte interval returned by `host_buffer()` and any extra
pages beyond the declared minimum. Rounding padding belongs to neither.
Decode offsets and counts as unsigned. For a positive stride, require
an aligned start in the closed interval from base to end and a count at
most `(end - start) / stride` rounded down. Compute the end in widened
arithmetic. At the end only an empty slice fits. Check element validity
and ordinary loan conflicts separately. An indirect result needs its own
aligned, disjoint storage. Raw exports trust the caller on these points.

Zero-copy access requires the same instance and live storage throughout
the call. No conflicting host access, reentry, growth or suspension may
intervene. A borrowed result extends the loan through its last use.
A new view after growth needs fresh bounds checks. Growth cannot expand
the negotiated buffer. Copy into owned storage before crossing a wait
or reject a request that requires a loan across it.

The [temporary heap](../../build/web/core.md#temporary-storage-across-calls)
is separate from the host buffer. Rewind only when no new allocation
can escape through results, failure payloads, inputs or effects. Preserve
earlier live results on both success and typed failure. A trap carries
no cleanup guarantee.

Use the [ABI map](../../build/web/core.md) to reconstruct source fields.
For a fallible call select the tag first and read only the selected
columns. Reject an unknown tag. For example, the successful words
`[0, 7, 1.25]` of [sample](../../../tests/compiler/wasm/core/fields.lyr)
describe the pair `(1.25, 7)`. Reading consecutive payload words would
reverse the fields. Opaque columns convey no permission to dereference.

### Suspension and completion

A named [poll operation](../../build/web/promises.md) uses the declared
async and host effects. Its name selects the callback. A JS Promise
supplies a completion, never authority for another effect. Copy text and
byte arguments before suspension. Keep a mutable destination exclusively
lent until completion or cancellation. Validate the complete reply before
committing bytes. On failure or cancellation leave the destination intact.

Match a completion to the run and the particular issuance of a request.
A slot number can be reused immediately after release. A host can capture
the identity of the pending entry in its continuation. Retire that entry
before signalling cancellation, even when abort listeners can reenter.
Only the current entry may commit, once. Discard stale success and failure,
releasing any returned resource. Cancellation ends the wait without
promising to undo external effects. Preserve the poll protocol's typed
error channel. A thrown exception or rejected Promise from a consumed
call rejects the run. Never invent an errno for it.

[JSPI](../../build/web/jspi.md) suspends one Wasm stack for immediately
awaited numeric calls. Require engine support before invoking callbacks.
An abort can end a wait even when the provider ignores the signal.
A late resolution cannot resume the abandoned computation. This gives
no preemption guarantee for a running loop. WASI component streams use
their selected world and have no implicit JS callback table.

### Host object lifetime

A host may retain a JS object behind a provider operation, as in a
[stream](../../build/web/promises.md). The provider owns the reference.
Scope the operation to its instance and run. A guest number alone cannot
recover the reference. Neither a JS object nor an arbitrary resource
handle is a new core argument type.

For a typed resource adapter require the ordinary owner, loan and release
rules. Moving transfers the unique release obligation. A loan cannot
outlive its owner or escape a synchronous call. Pending work must own
its retained state. Closing prevents new loans before disposal and waits
for active users to finish. If an open completes after cancellation,
dispose of its result once without publishing it. Retire identities
before reuse, including on teardown. A JS finalizer is never required
for correctness. A provider that cannot establish these conditions
cannot expose a safe binding.

## Capability ladder

Resolve capabilities per reachable operation, including implicit defaults,
panic paths, cleanup, helpers, generic instantiations and exported callbacks.

| Profile | Allowed assumptions |
| --- | --- |
| no_std | env.core, freestanding facade re-exports and explicitly supplied services. No ambient OS or standard runtime. |
| no_heap | No general heap. Fixed caller storage and bounded region providers are possible. |
| no_alloc | No dynamic reservation, including arena suballocation. Fixed local or static storage is possible. |
| freestanding | no_std plus no CRT, libc, host startup, OS services or dynamic loader. An explicit board allocator can be selected. |
| bare minimum | freestanding plus no_alloc, no TLS, no unwinding, no ambient entropy, no hidden initialization and no runtime thread service. |

No profile implies that all memory is free. A bounded stack is still a
resource. The Linux self-host route can use direct kernel services and
is not a bare-metal target. Hosted Darwin linkage is a separate profile.
A foreign object with unverified effects cannot silently satisfy no_alloc.
Require a reviewed import contract and a link audit.

## Board contract

Start with little-endian Cortex-M3 Thumb, soft-float base
[AAPCS32](https://github.com/ARM-software/abi-aa/blob/main/aapcs32/aapcs32.rst).
Support u8/u16/u32, signed counterparts, 32-bit pointers and C-layout
records of them. Use natural alignment. No hardware floating point,
operating system, process exit or system allocator is assumed.
A board descriptor names the CPU and features, address spaces, memory
ranges and permissions, reset and fault entry, vector slots, interrupt
priorities, stack bounds, section placement, initialization and halt
policy. Never infer hardware capabilities from the development host.

Require disjoint, nonwrapping flash and SRAM ranges. Validate reset
vectors at the board vector base, alignment of at least 128 bytes and
the next power of two covering the full table. Initial SP is an
eight-byte aligned exclusive stack top in SRAM or at its end. Reset PC
and implemented handler entries have the Thumb bit set and refer to
executable code after masking it. Reject missing required handlers.
Root the vector table, handlers and explicitly retained registration
sections before dead stripping. An explicitly provided reset shim and
a generated reset shim are mutually exclusive.

Before enabling interrupts, establish the stack, copy initialized data
from flash to RAM, zero bss, leave declared noinit ranges untouched and
invoke the checked nonreturning entry. No read of noinit as a typed value
without initialization evidence. Keep device mappings distinct from RAM.
Use volatile access for MMIO and explicit target barriers for ordering.
Reject unsupported atomics unless a selected implementation states its
interrupt and synchronization assumptions. Never substitute a lock in
an interrupt. Handlers must obey the board's calling and return protocol,
never block, allocate, unwind, suspend or take an interrupted lock.
Require a bound on nesting and on every reachable frame, including
hardware stacking, alignment pads, compiler saves and fault handling.
Fail a hard budget if any reachable indirect call or recursion is unbounded.

A trap enters an explicit nonreturning board policy. The bare minimum
defaults to a halt loop with no text formatting. An aborting fault is
not a cleanup path. Reject dependence on unwinding for mandatory cleanup.
Emit a loadable ELF and optional raw flash image. Raw output uses load
addresses and board-defined gap fill, never bss or address-space-sized
holes. Provide an address map beside it. Reject overlapping or oversized
regions before publishing either artifact.

## Size and linkage gates

Report per-root retention, loadable code, constants, initialized data,
zero-fill, noinit, alignment waste, relocations, unwind tables, symbols,
debug sidecars, total file bytes and peak RAM. Count data once in flash
and once in RAM. Include reserved stacks, scratch and peak live allocator
usage without double-counting a pre-reserved arena. Count actual load
ranges and gaps in the raw image. An ELF's file length is not a ROM budget.

Use function/data reachability, dead specialization elimination, summary
imports, compatible sharing and cold outlining. Never merge observable
addresses. Keep proof-only artifacts and debug metadata outside the
deployed image. Compare size builds with a matching hand-written peer at
identical target, safety checks, entry policy and optimization settings.
Any unexplained retained runtime or growth requires a symbol-level report.
Treat user byte limits as hard constraints after final linking, including
veneers and padding. Report a missed limit even if the compiler predicted
success.

Inspect full link inputs, archive members, map, relocations, undefined
symbols and load headers. Reject hidden CRT objects, constructors, dynamic
dependencies, libSystem, libc, libgcc, compiler-rt, unwinder, stack probes,
TLS and allocator hooks unless explicitly permitted by the selected
profile. Compiler-generated memory or wide arithmetic helpers must be
inlined or supplied as audited reachable Lyren code in the default profile.
A static link alone cannot establish the absence of libc.
