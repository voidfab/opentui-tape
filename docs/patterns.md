# Candle pattern reference

Shared vocabulary for one-bar patterns. Every pattern below has a matching
test fixture in `tests/visual/one-bar-patterns.visual.test.ts` so what we
say here is what the renderer produces.

## Conventions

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

## Future: pattern classification

A future module `opentui-tape/patterns` will expose a pure-function
classifier:

```ts
import { classify } from "opentui-tape/patterns"

const matches = classify(bar)
// → [{ name: "long-legged-doji", confidence: 0.91, bullish: null }]
```

Hooks for visual differentiation (highlighting matched cells) and a
plugin/scripting layer for user-defined patterns will follow. See
DESIGN.md §13 for the sketch.
