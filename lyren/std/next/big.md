# Whole numbers of any length

[Library modules of the next dialect](README.md)

`env.std.num.big` counts with whole numbers that no machine type holds. Nothing
overflows and nothing is rounded but a quotient, a root and an `f64`, as the tables
below say.

```text
$ cat primes.lyr
// The number of Fermat after 65537 is no prime, although nobody saw it for 90 years. A
// prime p gives 1 for 3 to the power p - 1, divided by p.
let env.std.num.big
let env.std.num.big.(big)

let main :=
  | () -> (
    log "F4 = ${told (above_power 16)}";
    log "F5 = ${told (above_power 32)}";
    let factor := big.of 641;
    let split  := above_power 32 |> big.over factor;
    log "F5 = 641 * ${big.shown split.whole} + ${big.shown split.rest}"
  )

// 2^n + 1.
let above_power : u32 -> big / alloc, fail oom :=
  | n -> (
    let one := big.of 1;
    one
      |> big.doubled n
      |> big.plus one
  )

let told : ref big -> string / alloc, fail oom, fail zero_divisor :=
  | p -> match passes p with
    | true  -> "${big.shown p} may be a prime"
    | false -> "${big.shown p} is none"

let passes : ref big -> bool / alloc, fail oom, fail zero_divisor :=
  | p -> (
    let one   := big.of 1;
    let three := big.of 3;
    match three |> big.power_in p (p |> big.less one) with
      | some rest -> is_one (big.to_i64 rest)
      | none      -> false
  )

let is_one : option i64 -> bool :=
  | (some 1) -> true
  | _        -> false
$ lyr exec primes.lyr
F4 = 65537 may be a prime
F5 = 4294967297 is none
F5 = 641 * 6700417 + 0
value ()
```

A `big` is a sign and a vector of digits of 64 bits, the lowest one first. The last
digit is above 0 and 0 is positive, so equal numbers have equal parts. A `big` owns its
digits and moves. Each function lends its inputs, changes none of them and makes a new
number, so `let` can name what a step gives and the next steps can read it more than
once.

| Function | Answer |
| --- | --- |
| `of n`, `of_u64 n` | The number of an `i64` or a `u64` |
| `copy x` | Another number with the same digits |
| `plus y x`, `less y x`, `times y x` | `x + y`, `x - y` and `x * y` |
| `negated x`, `absolute x` | `-x` and `x` without its sign |
| `over y x` | A `division` with `whole` and `rest`, where `whole` is `x / y` rounded down, as `div` and `mod` give them. The rest has the sign of `y` |
| `cut y x` | The same with `x / y` rounded toward zero, as `quot` and `rem` do. The rest has the sign of `x` |
| `power n x` | `x` to the power `n`, a `u32`. That of 0 is 1 |
| `power_in m n x` | The rest of `x` to the power `n` over `m`, where `n` is a `big`. `none` for an `n` below 0 |
| `gcd y x` | The greatest number that divides both. That of 0 and 0 is 0 |
| `root x` | The greatest `r` with `r * r` at most `x`, or `none` below 0 |
| `doubled n x`, `halved n x` | `x * 2^n`, and `x / 2^n` rounded down |
| `width x` | How many bits `x` needs without its sign |
| `order x y`, `is_zero x` | What `x` is to `y`, as an [`ordering`](cmp.lyr), and whether `x` is 0 |
| `to_i64 x`, `to_u64 x` | The same number in 64 bits, or `none` if it has no room there |
| `near x` | The nearest `f64`, of two the even one, and an infinite one past the greatest |
| `parse text`, `parse_in base text` | The number of a text, or the [`problem`](parse.md) with it |
| `shown x`, `shown_in base x` | The text, as `"-15"` and `"-f"` |

- **Causes.** `over`, `cut` and `power_in` fail with `zero_divisor` for a 0. Every
  function that makes a number may fail with `oom`.
- **Texts.** A text has one `-` or `+` at most and then digits alone. The
  [bases](num.lyr) are `binary`, `octal`, `decimal` and `hexadecimal`. `parse_in` takes
  a digit above 9 in either case, and `shown_in` writes small letters. A problem is
  `unfinished` for a text without digits or `stray at` for the byte that is none.
- **Order of the inputs.** The number that a step starts from comes last, so
  `x |> big.less y` is `x - y`. `order` reads as it stands: it tells what the first one
  is to the second one.

## Cost

n and m are the digits of 64 bits of the two inputs, the longer one first.

| Function | Time |
| --- | --- |
| `plus`, `less`, `order`, `doubled`, `halved`, `copy` | n |
| `times` | n * m, and from 32 digits on n * m^0.59, by Karatsuba's three products of halves |
| `over`, `cut` | (n - m) * m, by Knuth's algorithm D |
| `gcd` | n * n, by Lehmer's method, which goes through the digits once for about 37 steps of Euclid's |
| `root` | A division for each of Newton's steps. Each of these doubles the digits that are right |
| `power_in` | A product and a division for each bit of the exponent, and one more of both for each 1 |
| `parse`, `shown` in decimal | n * n, 19 decimal digits at a time |
| `parse_in`, `shown_in` in the other bases | n |

The digits lie in [limbs.lyr](num/limbs.lyr) and their texts in
[numerals.lyr](num/numerals.lyr). All of them come from one arena, which can
[give no digit twice](../../elaborate/vectors.md). A number that ends hands its memory
back, but a program that made 4,294,967,295 digits in all, 34 GB of them, gets `oom` for
the next one. [Two programs](../../../.x/bench/std/README.md) measure long numbers
beside Go and MoonBit.

This is no arithmetic for secrets. The time of a step depends on the numbers, and a
number that ends stays in the memory until something else takes its place.

## Laws

```text
x + y - y = x                       (x + y) * z = x * z + y * z
x = whole * y + rest, for over and cut and any y but 0
parse_in b (shown_in b x) = ok x    to_i64 (of n) = some n
halved n (doubled n x) = x          gcd (x * z) (y * z) = gcd x y * |z|
```

The [cases](../../../tests/next/num/big/cases.lyr) have each sign, each kind of digit
that a division corrects and each damage of a text, and the
[numbers](../../../tests/next/num/big/numbers.lyr) the powers, roots and conversions.
[many.lyr](../../../tests/next/num/big/many.lyr) compares 2,820 answers on numbers of up
to 8,000 bits with those of Python. The
[transcript](../../../tests/next/num/big/transcript.txt) runs them, most also in the
evaluator, and shows the error for a bare number in the place of a `big`.
