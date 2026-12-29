# Status and borrowed result peers

Use the [Linux x86-64 test entry](README.md#linux-x86-64-test-entry)
and the same two translation units, replacing peer.c with this block.
Build each role as C17 and as C++20. All four pairings must exit zero.
Change only the provider to write to out on failure by defining
BAD_FAILURE. Each caller must then exit one. Check for undefined symbols,
a dynamic section and an interpreter as in the base fixture.

The pair exercises the wire contract of [borrowed results](../../spec/35-abi.md#borrowed-results)
and [status returns](../../spec/35-abi.md#native-status-results). The
failure probe owns initialized sentinel storage and may inspect it.
An ordinary consumer never reads a failed output. No case treats a
matching address as proof of the borrow.

```c
#include <stdint.h>
#include <stddef.h>
#ifdef __cplusplus
#define SAFE noexcept
#define ASSERT static_assert
#define ALIGN alignof
extern "C" {
#else
#define SAFE
#define ASSERT _Static_assert
#define ALIGN _Alignof
#endif

typedef struct { const uint8_t *data; uint64_t len; } ly_bytes;
ASSERT(sizeof(ly_bytes) == 16, "size");
ASSERT(ALIGN(ly_bytes) == 8, "alignment");
ASSERT(offsetof(ly_bytes, data) == 0, "data");
ASSERT(offsetof(ly_bytes, len) == 8, "length");
ly_bytes ly_tail(const uint8_t *, uint64_t) SAFE;
int32_t ly_lookup(uint32_t, uint32_t *) SAFE;
uint32_t peer_run(void) SAFE;

#ifdef PROVIDER
ly_bytes ly_tail(const uint8_t *p, uint64_t n) SAFE {
    ly_bytes view = { p, n };
    if (n != 0) {
        view.data = p + 1;
        view.len = n - 1;
    }
    return view;
}
int32_t ly_lookup(uint32_t key, uint32_t *out) SAFE {
    if (key == 42) {
        *out = key;
        return 0;
    }
#ifdef BAD_FAILURE
    *out = 0;
#endif
    return key == 0 ? INT32_MIN : INT32_MAX;
}
#else
uint32_t peer_run(void) SAFE {
    const uint8_t bytes[] = { 7, 42 };
    ly_bytes empty = ly_tail(NULL, 0);
    ly_bytes end = ly_tail(bytes, 1);
    ly_bytes tail = ly_tail(bytes, 2);
    uint32_t out = UINT32_MAX;
    if (empty.len || end.len || tail.len != 1) return 0;
    if (tail.data != bytes + 1 || *tail.data != 42) return 0;
    if (ly_lookup(0, &out) != INT32_MIN || out != UINT32_MAX) return 0;
    if (ly_lookup(1, &out) != INT32_MAX || out != UINT32_MAX) return 0;
    if (ly_lookup(42, &out) != 0) return 0;
    return out;
}
#endif
#ifdef __cplusplus
}
#endif
```

A generated Rust 2024 consumer should expose the following raw surface.
The C provider accepts a null input only at length zero. Keep the pointer
raw until the safe adapter has established all slice preconditions.

```rust
#[repr(C)]
pub struct Bytes { pub data: *const u8, pub len: u64 }
const _: () = {
    assert!(core::mem::size_of::<Bytes>() == 16);
    assert!(core::mem::align_of::<Bytes>() == 8);
    assert!(core::mem::offset_of!(Bytes, data) == 0);
    assert!(core::mem::offset_of!(Bytes, len) == 8);
};
unsafe extern "C" {
    pub fn ly_tail(p: *const u8, n: u64) -> Bytes;
    pub fn ly_lookup(key: u32, out: *mut u32) -> i32;
}
```

For Zig 0.15.2 the equivalent target surface is

```zig
pub const Bytes = extern struct { data: ?[*]const u8, len: u64 };
comptime {
    if (@sizeOf(Bytes) != 16 or @alignOf(Bytes) != 8 or
        @offsetOf(Bytes, "data") != 0 or @offsetOf(Bytes, "len") != 8)
        @compileError("ly_bytes layout");
}
pub extern fn ly_tail(p: ?[*]const u8, n: u64) Bytes;
pub extern fn ly_lookup(key: u32, out: *u32) i32;
```

The nonnull output in Zig assumes the reviewed status contract.
With only a header use a nullable raw pointer and require the caller
to establish the foreign preconditions. These are reference declarations.
A peer build does not prove that a generator emitted them.
