# Checks that ask once

A program of the full dialect checks each address before it reads or writes there. A list
or a text has several words side by side, so a program often checks the same address again,
or the one four bytes behind it. [`checks`](README.md#optimize-a-module) leaves the second
check out. This block reads two neighbours of a list:

```text
a = lt_u p 65533; check a; x = load32 p
q = add p 4
b = lt_u q 65533; check b; y = load32 q
```

becomes

```text
a = lt_u p 65529; check a; x = load32 p
q = add p 4
y = load32 q
```

## A check that is there already

A check of a value goes if a check of the same value dominates it. `ranges` finds this too,
but only as long as it has room for what it learns about a block.

## One check for two

`x < 65533` and `x + 4 < 65533` hold together exactly if `x < 65529`. If both checks stand in
one block, the first comparison takes that number and the second check goes. The number is the
lesser one of the first limit and of the second one without the distance. It never grows, so
whatever the first check has let pass was right before too.

The run now traps before it does what stands between the two checks. So the pass only joins
them if nobody can [tell](../.x/spec/semantics.md#joined-checks):

| Between them | Joined |
| --- | --- |
| Operations that cannot trap, `leave` and `room` | Yes |
| A load or a store that is inside of the memory for each word that the first check lets pass | Yes |
| Any other load or store, or a division by a word that may be 0 | No, since it may trap first |
| A call, `spend`, `enter`, `read`, `write`, `send`, `stop`, `copy`, `fill` or an atomic form | No |

And the numbers have to fit:

- Both compare by `lt_u` with a literal, in 32 bits, and both addresses are the same value
  plus a literal. The pass follows up to four additions.
- The second address is not below the first one. A check of `x + 4` in front of one of `x`
  says nothing about an `x` for which the sum wraps.
- The first limit is at most 2147483648 and the distance less than that, so the sum cannot
  wrap.
- Nobody but the first check reads its comparison, since that gives another answer now.

## Order

`checks` comes behind `frames`, `once` and the last `line`, which take charges out of the way
and make longer blocks, and behind the last `loads` and `share`, after which more addresses
are one value. The `ranges` in front of it decides the tests on words that `loads` has found.

## What it brings

The [measurements](../../.x/bench/optimizer.md#checks-that-ask-twice--2026-12-26) count 1.02
times fewer instructions for 27 programs of the full dialect on x86-64, from nothing for a
search in a text up to 1.08 times for a list, and 1.2 percent fewer bytes. A processor
foresees each of these checks, so the time gets hardly shorter.

[checks.lyr](checks.lyr) is the pass. The module `rechecked` of the
[suite](../../tests/compiler/coda/graph/README.md#passes) has a function for each rule.
