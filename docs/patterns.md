# Candle pattern reference

Shared vocabulary for one-bar patterns. Every pattern below has a matching
test fixture in `tests/visual/one-bar-patterns.visual.test.ts` so what we
say here is what the renderer produces.

## Conventions

- **Liquid-market continuity.** Multi-bar fixtures default to
  `bar[N+1].open == bar[N].close` — the price level at which one
  bar closes is the same level at which the next bar opens. This
  matches what real candlestick charts show in liquid, efficient
  markets and makes the visual transitions cell-aligned. Exceptions
  are patterns that are *defined* by gaps: piercing line, dark
  cloud cover, kicker, morning/evening (doji) star, abandoned
  baby. Those fixtures intentionally show the gap their definition
  requires.
- **OHLC**: `open`, `high`, `low`, `close` prices.
- **Body**: rectangle from `open` to `close`. Bull when `close > open`,
  bear when `close < open`, doji when `close == open`.
- **Body at TOP**: body's price range sits near `high`. Visually, the
  body is in the upper portion of the bar's vertical span.
- **Body at BOTTOM**: body sits near `low`. Body in the lower portion.
- **Upper wick**: thin line from `high` down to body top.
- **Lower wick**: thin line from body bottom down to `low`.

In our renderer (one glyph per cell, no overlap):

| Glyph | Meaning |
|---|---|
| `█` | Body fills the cell |
| `▀` | Body in upper half of cell |
| `▄` | Body in lower half of cell |
| `─` | True doji marker (`open == close`, body height ≈ 0) |
| `│` | Wick |
| (empty) | No content / wick fragment too small |

A small body straddling cells renders as `▄` + `▀` (adjacent half-blocks
that visually merge into a small block — distinct from `│ │` wicks
above and below). Bodies are deliberately rendered as filled blocks,
never as horizontal lines (except `─` for true dojis), so the body
vs wick distinction is unambiguous at terminal resolution.

Body colour is bull (default green), bear (default red), or doji (grey)
depending on `close` vs `open`. Wicks use the wick colour
(default light grey). `─` uses the doji colour.

## Single-bar patterns

For each pattern: canonical OHLC under price ≈ 100, expected silhouette,
and the trading-context interpretation (which our library does not act
on — it only renders the shape).

### Doji

`open ≈ close`, with modest wicks both sides. Indecision.

```
│
─
│
```

OHLC: O=100, H=100.5, L=99.5, C=100.

### Long-Legged Doji

`open == close`, very long wicks both sides. Strong indecision after a
move; market explored both directions and returned to open.

```
│
│
│
─
│
│
│
```

OHLC: O=100, H=101.5, L=98.5, C=100.

### Gravestone Doji

`open == close == low`, long upper wick, **no** lower wick.
Body sits at the BOTTOM of the bar. Bearish reversal at tops.

```
│
│
│
│
│
─    ← body at the LOW (bottom of bar)
```

OHLC: O=99, H=101.5, L=99, C=99.

### Dragonfly Doji

`open == close == high`, long lower wick, **no** upper wick.
Body sits at the TOP of the bar. Bullish reversal at bottoms.

```
─    ← body at the HIGH (top of bar)
│
│
│
│
│
```

OHLC: O=101.5, H=101.5, L=99, C=101.5.

### Bullish Marubozu

Large bull body, **no wicks**: `open == low`, `close == high`.
Strong continuation up; buyers in control top to bottom of the bar.

```
█
█
█
█    ← solid block, bull colour
█
█
```

OHLC: O=99, H=101.5, L=99, C=101.5.

### Bearish Marubozu

Large bear body, **no wicks**: `open == high`, `close == low`.
Strong continuation down.

```
█
█
█
█    ← solid block, bear colour
█
█
```

OHLC: O=101.5, H=101.5, L=99, C=99.

### Hammer

Small body at the TOP of the bar, long lower wick (≥ 2× body), little
or no upper wick. Bullish reversal when seen at bottoms.

Note: shape is identical to **Hanging Man**; the difference is purely
contextual (where in the trend it appears).

```
█    ← small bull body at top
│
│
│
│
│
```

OHLC: O=100.8, H=101, L=98.5, C=101.

### Hanging Man

Same silhouette as Hammer but appears at TOPS rather than bottoms.
Bearish reversal interpretation. Often shown with a small bear body
to differentiate visually.

```
▄    ← small bear body at top
│
│
│
│
│
```

OHLC: O=100.9, H=101, L=98.5, C=100.7.

### Inverted Hammer

Small body at the BOTTOM, long upper wick, little or no lower wick.
Bullish reversal when seen at bottoms (buyers tested the highs but
couldn't hold; still, attempted advance signals waning sellers).

Note: shape is identical to **Shooting Star**; context differs.

```
│
│
│
│
│
█    ← small bull body at bottom
```

OHLC: O=99, H=101.5, L=99, C=99.2.

### Shooting Star

Same silhouette as Inverted Hammer but appears at TOPS. Bearish reversal.
Typically shown with a small bear body.

```
│
│
│
│
│
▄    ← small bear body at bottom
```

OHLC: O=99.5, H=101.5, L=99.4, C=99.4.

### Spinning Top

Small body, wicks of similar length on both sides. Indecision but with
a body (vs Doji which has effectively no body).

```
│
│
█    ← small body
│
│
```

OHLC: O=100, H=101, L=99, C=100.1 (bullish spinning top).

### Bullish Spinning Top

Spinning top with `close > open` (bull-coloured small body).

```
│
│
█    ← bull colour
│
│
```

OHLC: O=100, H=101, L=99, C=100.2.

### Bearish Spinning Top

Spinning top with `close < open` (bear-coloured small body).

```
│
│
▄    ← bear colour
│
│
```

OHLC: O=100.2, H=101, L=99, C=100.

---

## Multi-bar patterns

Each multi-bar pattern below has a matching test fixture in
`tests/visual/multi-bar-patterns.visual.test.ts` and a corresponding
classifier unit test in `tests/patterns.test.ts`. The OHLC values are
the same across all three so a change in one place surfaces a
contradiction with the others.

The classifier is in `src/patterns/index.ts` and accepts either a
single `OHLC` or an array; multi-bar matches consume the *trailing*
bars of the input.

> **Char-only snapshots are colour-blind.** Bullish-engulfing and
> bearish-engulfing produce identical silhouettes (same OHLC geometry,
> opposite body colours). Likewise piercing-line vs dark-cloud-cover
> render geometrically as mirror layouts but their character output
> can be very similar. The classifier distinguishes them via the body
> colour (sign of `close - open`); the visual snapshot only locks the
> shape.

### Bullish Engulfing

A small bear body followed by a larger bull body whose price range
fully contains the prior body's range. Bullish reversal at lows.

Liquid-market continuity: `B.open == A.close`. The classifier
accepts boundary-inclusive body containment, so bodies that touch
at the engulfee's bottom still count.

| | open | high | low | close |
|---|---|---|---|---|
| A | 100.4 | 100.5 | 100.0 | 100.0 |
| B | 100.0 | 101.0 | 100.0 | 100.9 |

Bar B's body (`100.0..100.9`) engulfs bar A's body (`100.0..100.4`).

### Bearish Engulfing

Mirror image: small bull body, then a larger bear body engulfing it.
`B.open == A.close`.

| | open | high | low | close |
|---|---|---|---|---|
| A | 100.0 | 100.5 | 100.0 | 100.4 |
| B | 100.4 | 100.4 |  99.5 |  99.6 |

### Bullish Harami

A long bear body followed by a small bull body that fits *inside* the
bear body's price range. Implied bullish reversal — the down-momentum
has stalled. Liquid-market continuity: `B.open == A.close`.

| | open | high | low | close |
|---|---|---|---|---|
| A | 102.0 | 102.2 |  99.5 |  99.8 |
| B |  99.8 | 100.5 |  99.7 | 100.4 |

The classifier requires `body(B) ≤ 0.5 × body(A)`. The small body
criterion is RELATIVE, not absolute — the harami is named for the
inner body being dominated by the outer body, regardless of how the
inner bar's wick spans relate to its own body.

### Bearish Harami

`B.open == A.close`.

| | open | high | low | close |
|---|---|---|---|---|
| A |  99.8 | 102.2 |  99.5 | 102.0 |
| B | 102.0 | 102.1 | 101.3 | 101.4 |

### Piercing Line

| | open | high | low | close |
|---|---|---|---|---|
| A | 102.0 | 102.2 | 99.5 |  99.8 |
| B |  99.3 | 101.5 | 99.2 | 101.2 |

A long bear body, then a bull bar that gaps DOWN (opens below A's
low), reverses, and closes ABOVE A's body midpoint but BELOW A's
open. Strong bullish reversal — the gap-down failed.

### Dark Cloud Cover

| | open | high | low | close |
|---|---|---|---|---|
| A |  99.8 | 102.2 |  99.5 | 102.0 |
| B | 102.5 | 102.7 | 100.5 | 100.6 |

A long bull body, then a bear bar that gaps UP, reverses, and closes
BELOW A's body midpoint but ABOVE A's open. Bearish reversal.

### Three White Soldiers

Three consecutive long bull bars, each closing higher than the last,
each opening within the previous bar's body, each with small upper
wicks. Strong bullish continuation/reversal. Liquid-market
continuity: `B.open == A.close`, `C.open == B.close`.

| | open | high | low | close |
|---|---|---|---|---|
| A |  99.5 | 100.55 |  99.45 | 100.5 |
| B | 100.5 | 101.55 | 100.45 | 101.5 |
| C | 101.5 | 102.55 | 101.45 | 102.5 |

### Three Black Crows

Mirror image: three long bear bars, stair-stepped down with small
lower wicks. Strong bearish continuation/reversal. Liquid-market
continuity: `B.open == A.close`, `C.open == B.close`.

| | open | high | low | close |
|---|---|---|---|---|
| A | 100.5 | 100.55 | 99.45 | 99.5 |
| B |  99.5 |  99.55 | 98.45 | 98.5 |
| C |  98.5 |  98.55 | 97.45 | 97.5 |

### Morning Star

Three-bar bullish reversal:
- Bar A: long bear body.
- Bar B (the "star"): small body that gaps DOWN below bar A's close.
- Bar C: long bull body that closes well into bar A's body
  (above its midpoint).

| | open | high | low | close |
|---|---|---|---|---|
| A | 102.0 | 102.2 | 99.5 |  99.7 |
| B |  99.4 |  99.6 | 99.2 |  99.5 |
| C |  99.8 | 101.5 | 99.7 | 101.3 |

The star's body must be at most half the size of the smaller of the
outer two bodies (relative criterion, like the harami).

### Evening Star

Mirror image: long bull, small star gapping UP, long bear closing
into bull body's midpoint.

| | open | high | low | close |
|---|---|---|---|---|
| A |  99.7 | 102.2 |  99.5 | 102.0 |
| B | 102.4 | 102.6 | 102.3 | 102.5 |
| C | 102.0 | 102.1 | 100.4 | 100.5 |

### Bullish Kicker

The strongest two-bar reversal: a long bear bar followed by a long
bull bar whose open is at or above bar A's open. The gap is on the
SAME side that bar B advances — buyers took control instantly with
no overlap.

| | open | high | low | close |
|---|---|---|---|---|
| A | 102 | 102.1 | 99   | 99.1 |
| B | 103 | 104.1 | 102.9 | 104  |

### Bearish Kicker

Mirror: long bull, then long bear opening at or below bar A's open.

| | open | high | low | close |
|---|---|---|---|---|
| A | 99 | 102 | 98.9 | 102 |
| B | 98 | 98.1 | 96.9 | 97  |

### Tweezer Top

Two adjacent bars (typically bull then bear) whose **highs match**
within `tweezerTolerance` × max(range). Signals exhaustion of buying
pressure at the matched level — resistance found.

| | open | high | low | close |
|---|---|---|---|---|
| A | 99    | 102.0 | 99    | 101.8 |
| B | 101.8 | 102.0 | 100.5 | 100.6 |

### Tweezer Bottom

Two adjacent bars (typically bear then bull) whose **lows match**.
Support found.

| | open | high | low | close |
|---|---|---|---|---|
| A | 101   | 101.5 | 99.0 |  99.2 |
| B |  99.2 | 100.5 | 99.0 | 100.4 |

### Morning Doji Star

Variant of Morning Star where the middle bar is a true doji (body
height ≤ `dojiBodyRatio` × range). Returned IN ADDITION to
`morning-star` for the same fixture — the doji-star variant is a
stricter, higher-confidence form.

| | open | high | low | close |
|---|---|---|---|---|
| A | 102  | 102.2 | 99.5 |  99.7 |
| B |  99.4 |  99.5 | 99.3 |  99.4 |
| C |  99.6 | 101.6 | 99.5 | 101.4 |

### Evening Doji Star

Mirror image.

| | open | high | low | close |
|---|---|---|---|---|
| A |  99.5 | 102.2 |  99.3 | 102.0 |
| B | 102.5 | 102.6 | 102.4 | 102.5 |
| C | 102.2 | 102.3 | 100.4 | 100.5 |

### Bullish Abandoned Baby

Strictest of the doji-star family: the doji middle bar's *entire
range* (high to low, including wicks) gaps below both neighbours'
ranges. The doji is "abandoned" — no wick touches the prior or
following bar.

| | open | high | low | close |
|---|---|---|---|---|
| A | 102  | 102.2 | 99.3  |  99.5  |
| B |  98.8 |  99.0 | 98.6  |  98.8  |
| C |  99.5 | 101.5 | 99.4  | 101.4  |

The classifier returns `bullish-abandoned-baby` ALONGSIDE
`morning-doji-star` and `morning-star` for fixtures that meet the
strictest gap criterion.

### Bearish Abandoned Baby

Mirror image.

| | open | high | low | close |
|---|---|---|---|---|
| A |  99.5 | 102.2 |  99.3 | 102.0 |
| B | 102.5 | 102.7 | 102.4 | 102.5 |
| C | 102.0 | 102.2 | 100.4 | 100.5 |

### Three Inside Up

Confirmed Bullish Harami: bars A+B form a bullish harami (long bear,
small bull inside the bear body), and bar C is a bull bar that closes
ABOVE bar A's open. The third bar invalidates the prior bear leg.
Liquid-market continuity: `B.open == A.close`, `C.open == B.close`.

| | open | high | low | close |
|---|---|---|---|---|
| A | 102.0 | 102.2 |  99.5 |  99.8 |
| B |  99.8 | 100.5 |  99.7 | 100.4 |
| C | 100.4 | 102.5 | 100.3 | 102.3 |

### Three Inside Down

Mirror image. `B.open == A.close`, `C.open == B.close`.

| | open | high | low | close |
|---|---|---|---|---|
| A |  99.8 | 102.2 |  99.5 | 102.0 |
| B | 102.0 | 102.1 | 101.3 | 101.4 |
| C | 101.4 | 101.5 |  99.5 |  99.7 |

### Three Outside Up

Confirmed Bullish Engulfing: bars A+B form a bullish engulfing, and
bar C is a bull bar that closes ABOVE bar B's close (continuation of
the reversal). Liquid-market continuity: `B.open == A.close`,
`C.open == B.close`.

| | open | high | low | close |
|---|---|---|---|---|
| A | 100.4 | 100.5 | 100.0 | 100.0 |
| B | 100.0 | 101.0 | 100.0 | 100.9 |
| C | 100.9 | 101.5 | 100.9 | 101.4 |

### Three Outside Down

Mirror image. `B.open == A.close`, `C.open == B.close`.

| | open | high | low | close |
|---|---|---|---|---|
| A | 100.0 | 100.5 | 100.0 | 100.4 |
| B | 100.4 | 100.4 |  99.4 |  99.5 |
| C |  99.5 |  99.5 |  98.6 |  98.7 |

---

## Pattern classifier

The classifier is `classify(input, options?)` from
`opentui-tape/patterns`. It accepts either a single `OHLC` or an
array, and returns `PatternMatch[]` sorted by descending confidence:

```ts
import { classify } from "opentui-tape/patterns"

const matches = classify([barA, barB, barC])
// → [
//     { name: "morning-star",  confidence: 0.78, bullish: true  },
//     { name: "bullish-engulfing", confidence: 0.41, bullish: true  },
//   ]
```

Properties:

- **Pure**: same input → same output. No clock, no IO, no mutation.
- **Multi-match**: a sequence may match several patterns; all returns
  above the per-pattern detection floor are included. Callers decide
  which to act on.
- **Trailing-bar focus**: for an array input, the returned matches
  cover (a) single-bar matches on the *last* bar and (b) multi-bar
  matches that consume the last 2..N bars. Older single-bar matches
  are not returned — `classify(bars[i])` to inspect a specific bar.
- **Tunable**: `ClassifyOptions` exposes the thresholds (small-body
  ratio, doji-body ratio, large-body ratio, marubozu-body ratio,
  long-wick ratio, wick-symmetry ratio, tweezer tolerance). Defaults
  are tuned for equities/indices; crypto/FX may want overrides.

Plugin registration and a PineScript-style DSL are intentionally out
of scope for v0 — see DESIGN.md §12 for the longer-term sketch.
