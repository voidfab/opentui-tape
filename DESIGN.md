# opentui-tape — Design Document

## 1. Purpose

`opentui-tape` is a domain library for **realtime financial visualisations in the
terminal**, built on top of [`@opentui/core`](https://github.com/anomalyco/opentui)
and [`opentui-glyphfit`](https://github.com/voidfab/opentui-glyphfit).

It contributes the layer that does not yet exist in either dependency:

- **Sub-cell numerical primitives** — turning OHLC, depth, and option series into
  per-cell ShapeVectors at fractional-tick precision.
- **Curated chart charsets** — semantically-named subsets of glyphfit's
  analytically-derived shape data (CANDLE, SPARK, DEPTH, AXIS).
- **Streaming `Renderable` subclasses** for OpenTUI — `Candle`, `Sparkline`,
  `DepthLadder`, `OrderBook`, `OptionChain`, `Heatmap`, `TickerTable` — that
  consume tick streams with single-update discipline.
- **Streaming-discipline patterns** — Renderable subclasses that mutate
  in place on tick deltas and only request renders when visible state
  changes.

Note: animation components like `Shimmer` and `Drawer` are *not* part of
tape. They live in the sibling [opentui-aestheta] monorepo as standalone
micro-libraries. Tape's demos compose them; tape's library does not depend
on them.

[opentui-aestheta]: ../opentui-aestheta

The target is a working trader-grade dashboard built in hundreds of lines, not
thousands, with sub-millisecond per-tick render cost.

---

## 2. Problem Statement

### 2.1 What OpenTUI + glyphfit can already do

Both upstream libraries are mature and overlap-free with this one. To avoid
re-inventing, the boundaries are documented explicitly:

| Capability | Provided by | Notes |
|---|---|---|
| Native cell buffer + dirty diffing | `@opentui/core` | Zig-side per-cell diff, no need to track in JS. |
| Yoga flexbox layout | `@opentui/core` (`Box`) | Full flexbox via `yoga-layout`. |
| `Renderable` lifecycle | `@opentui/core` | `renderSelf`, `requestRender`, `onResize`. |
| Animation engine | `@opentui/core` (`Timeline`) | Keyframed, easing, parallel/sequence. |
| Keyboard + mouse | `@opentui/core` (`KeyHandler`) | Kitty protocol, vim binds, mouse events. |
| Box-drawing borders | `@opentui/core` (`Box`) | All standard styles built in. |
| Text + tables | `@opentui/core` (`Text`, `TextTable`) | TextTable handles dense rows already. |
| Intensity → glyph (sampling path) | `opentui-glyphfit` | 6-point sample → charset match. |
| Charset shape data | `opentui-glyphfit` | BRAILLE, BLOCKS, BOX, ASCII, SHADE — all analytic. |
| Frame-to-frame char hysteresis | `opentui-glyphfit` (`StickyMatcher`) | Suppresses shimmer at Voronoi boundaries. |
| Palettes | `opentui-glyphfit` | FIRE, OCEAN, SYNTHWAVE, etc. |

### 2.2 What is missing today

| Scenario | Current state | Desired state |
|---|---|---|
| OHLC bar with high at 0.6 of a cell | Round to whole-cell `█` | `▆` with correct top fraction |
| 1-tick price update on a 200×50 chart | No domain API; user hand-calls `drawChar` | `chart.onTick(t)` mutates only the affected cells |
| Streaming bid/ask depth ladder | Not represented | `DepthLadder` with left-eighth blocks per level |
| Option chain with IV/OI heatmap | Not represented | `OptionChain` that maps Greeks to palette + glyph |
| Ticker tape with shimmer on level break | No animation primitive scoped to data deltas | `<Shimmer trigger={priceCrossedLevel}>` |
| Slide-in trade ticket | Manual width animation | `<Drawer side="right" open={…}>` |

### 2.3 Root cause

`@opentui/core` is domain-agnostic — it draws boxes, text, and frame buffers,
and has no opinion on what a "candle" is. `opentui-glyphfit` is also
domain-agnostic — it answers "given an intensity field, what character best
represents this cell?" Neither answers the more useful question for a trading
UI: "given OHLC values and a price scale, what cells do I draw and what
codepoints go in them?"

Bridging that gap is the only job of `opentui-tape`.

---

## 3. Non-Goals

- **Not a layout engine.** Layout is `@opentui/core`'s job. Tape primitives
  are leaf `Renderable`s that fit into Box/flex children like any other.
- **Not a buffer-diff library.** OpenTUI's Zig core diffs cells natively.
  Tape primitives call `drawChar`/`drawShapeCells` and trust the buffer.
- **Not a market-data client.** Tape consumes `AsyncIterable<Tick>` (or
  similar). Polygon/Coinbase/FIX adapters live in companion packages
  (`tape-store`, `tape-sources/*`).
- **Not a charting kitchen sink.** No technical indicator library, no
  drawing tools, no chart annotations beyond what's needed for the dashboard
  use case. Indicators are pure functions in user code that produce series
  consumable by tape primitives.
- **Not a font-rasterising image renderer.** Glyphfit owns that path.
- **Not a React/Solid framework.** Optional `@opentui/react` bindings ship
  in a sub-export (`opentui-tape/react`) but the core API is plain
  `Renderable` subclasses.

---

## 4. Approach

### 4.1 Three-layer model

```
┌─────────────────────────────────────────────────────────────┐
│  Layer 3: Renderables                                       │
│  Candle, Sparkline, DepthLadder, OrderBook, OptionChain,    │
│  Heatmap, TickerTable, Shimmer, Drawer                      │
│  Subclass @opentui/core's Renderable, own a tiny mutable    │
│  state, call requestRender() on data delta.                 │
└──────────────────┬──────────────────────────────────────────┘
                   │ uses
                   ▼
┌─────────────────────────────────────────────────────────────┐
│  Layer 2: Cell math (pure)                                  │
│  candleCells(ohlc, scale, rect) → Iterable<CellOp>          │
│  sparkCells(series, rect)       → Iterable<CellOp>          │
│  depthCells(levels, scale, rect)→ Iterable<CellOp>          │
│  Pure, allocation-light, deterministic, fully testable      │
│  without any buffer.                                        │
└──────────────────┬──────────────────────────────────────────┘
                   │ emits ShapeVectors, consumes via
                   ▼
┌─────────────────────────────────────────────────────────────┐
│  Layer 1: Direct-shape draw (one new glyphfit API)          │
│  drawShapeCells(buffer, ops, charset)                       │
│  Skips intensity-field sampling. Each op is already a       │
│  ShapeVector → match → drawChar. ~70% cheaper than the      │
│  intensity path for charts.                                 │
└─────────────────────────────────────────────────────────────┘
```

`drawShapeCells` lives in `opentui-glyphfit` (it's a glyphfit primitive); the
rest of the stack lives here.

### 4.2 The core primitive: `CellOp`

```ts
interface CellOp {
  x: number          // cell column, absolute in the destination buffer
  y: number          // cell row
  sv: ShapeVector    // 6-element ink coverage [top-l, top-r, mid-l, mid-r, bot-l, bot-r]
  fg: RGBA
  bg: RGBA
}
```

A frame is a stream of `CellOp`s. Layer-2 functions emit them; layer-1 turns
them into glyphs and draws them. The buffer's native diff handles "what
actually changed".

### 4.3 Sub-cell precision

The single biggest visual win over asciichart/chartscii/tickrs is fractional
cell rendering. Where existing libraries round a candle's high to the nearest
whole cell, tape uses ShapeVector to render a candle whose body ends at 0.6
of a cell as `▆` (a 6/8-block) in that boundary cell.

```
Price scale: $100.00 → row 0
             $99.95  → row 1
             $99.90  → row 2
             ...

Candle: open=99.94, high=99.96, low=99.91, close=99.93

Row 0: . ← above high
Row 1: ▆ ← high reaches 0.6 into this cell  (sv: bot=1,1,1,1, mid=0.6,0.6 above)
Row 2: █ ← body fills entirely               (sv: 1,1,1,1,1,1)
Row 3: ▃ ← low extends 0.3 below             (sv: top fades, bot=0.3,0.3)
```

The math: linear-interpolate price → cell-fraction; emit a ShapeVector with
correct top/mid/bot coverage; let glyphfit's matcher pick the closest
codepoint from the CANDLE charset.

### 4.4 Curated charsets (added to glyphfit)

All four are subsets of existing glyphfit shape data — no new shape
derivation needed.

| Charset | Members | Use |
|---|---|---|
| `CANDLE` | `█▄▀▌▐▖▗▘▝│ ` plus `▂▃▅▆▇` (eighths) | OHLC bodies + wicks |
| `SPARK`  | `▁▂▃▄▅▆▇█` (lower-eighth blocks) | Sparklines, small bar charts |
| `DEPTH`  | `▏▎▍▌▋▊▉█` (left-eighth blocks)  | Horizontal depth/volume bars |
| `AXIS`   | `─│┌┐└┘├┤┬┴┼` (box-drawing)      | Chart axes, separators, gridlines |

Each is exported from `opentui-glyphfit` (as a follow-up PR, see §10) and
re-exported from `opentui-tape` for ergonomics.

### 4.5 Streaming discipline

Layer-3 `Renderable`s subscribe to data sources and `requestRender()` only
on meaningful state changes — not on every wall-clock tick. The buffer-level
diff in `@opentui/core` ensures unchanged cells never reach the wire.

```ts
class Candle extends Renderable {
  private bars: OHLC[] = []
  private lastBarHash: number = 0

  onTick(tick: Tick): void {
    const updated = updateBars(this.bars, tick)         // pure
    const hash = hashTailBar(updated)
    if (hash === this.lastBarHash) return                // nothing visible changed
    this.bars = updated
    this.lastBarHash = hash
    this.requestRender()                                  // Zig core diffs after we draw
  }

  protected renderSelf(buffer: OptimizedBuffer): void {
    const ops = candleCells(this.bars, this.scale, this.rect)
    drawShapeCells(buffer, ops, CANDLE)
  }
}
```

### 4.6 Animation: Timeline-keyed deltas

OpenTUI's `Timeline` already does keyframed easing. Tape composes with it
rather than replacing it.

- **Shimmer**: a Timeline that drives an fg-color interpolation between
  base and accent over 400 ms; `Shimmer` renderable applies the current
  color to its child during render.
- **Drawer**: a Timeline that drives a width fraction 0→1; `Drawer` clips
  its child's render rectangle accordingly. No glyph trickery needed —
  this is plain rectangle animation, but the package ships it because it's
  ubiquitous in trading UIs.

---

## 5. API Design

### 5.1 Imperative core

```ts
import { Candle, candleCells, CANDLE } from "opentui-tape"
import { CliRenderer, BoxRenderable } from "@opentui/core"

const root = new BoxRenderable(ctx, { width: "100%", height: "100%" })
const chart = new Candle(ctx, {
  width: 120, height: 30,
  scale: { min: 99.5, max: 101.5 },
  bars: initialBars,
})
root.add(chart)

stream.on("tick", t => chart.onTick(t))
```

### 5.2 Declarative (React) — optional sub-export

```tsx
import { Candle, Sparkline, TickerTable } from "opentui-tape/react"

function Desk() {
  const bars = useTickStream("BTC-USD")
  return (
    <box flexDirection="row">
      <Candle bars={bars} width={120} height={30} />
      <Sparkline data={bars.map(b => b.close)} width={40} height={6} />
    </box>
  )
}
```

### 5.3 Cell-math functions (pure, exported)

```ts
candleCells(bars: OHLC[], scale: Scale, rect: Rect, theme?: CandleTheme): Iterable<CellOp>
sparkCells(series: number[], rect: Rect, theme?: SparkTheme): Iterable<CellOp>
depthCells(levels: DepthLevel[], scale: Scale, rect: Rect, theme?: DepthTheme): Iterable<CellOp>
heatmapCells(grid: Float32Array, w: number, h: number, rect: Rect, palette: Palette): Iterable<CellOp>
```

Each is a generator. `Renderable.renderSelf` consumes the iterable and feeds
it to `drawShapeCells`. Generators allow zero-allocation iteration in the hot
path (a single mutable `CellOp` reused across yields, like glyphfit's
`sampleShapeVectorInto`).

### 5.4 Renderable surface

```ts
new Candle(ctx, options)         // OHLC chart with auto-scaling
new Sparkline(ctx, options)      // single-row or multi-row mini chart
new DepthLadder(ctx, options)    // bid/ask ladder with left-eighth bars
new OrderBook(ctx, options)      // L2 book, ladder + trade tape
new OptionChain(ctx, options)    // strike grid, IV/OI heatmap
new Heatmap(ctx, options)        // generic grid heatmap (correlation, vol surface)
new TickerTable(ctx, options)    // dense rows: symbol price Δ% vol, sortable
new Shimmer(ctx, options)        // wraps a child, pulses fg on `trigger`
new Drawer(ctx, options)         // wraps a child, slides on `open`
```

Every renderable accepts `theme?: Theme` for fg/bg/palette overrides. Default
theme is monochrome-on-black; presets `BLOOMBERG` (orange/black) and
`SYNTHWAVE` (re-exported from glyphfit) ship in `opentui-tape/themes`.

### 5.5 Data shapes

```ts
interface Tick {
  symbol: string
  ts: number       // ms since epoch
  price: number
  size?: number
  side?: "bid" | "ask" | "trade"
}

interface OHLC {
  ts: number
  open: number
  high: number
  low: number
  close: number
  volume?: number
}

interface DepthLevel {
  price: number
  size: number
  side: "bid" | "ask"
}

interface OptionQuote {
  strike: number
  expiry: number
  type: "call" | "put"
  bid: number
  ask: number
  iv?: number
  oi?: number
  greeks?: { delta?: number, gamma?: number, theta?: number, vega?: number }
}
```

Shapes are deliberately minimal and field-extensible. The library never
mutates input data.

### 5.6 Errors

Inherits the glyphfit pattern:

```ts
class TapeError extends Error {}
class InvalidSeriesError extends TapeError {}      // NaN/missing OHLC fields
class InvalidScaleError extends TapeError {}       // min >= max, non-finite
class InvalidRectError extends TapeError {}        // negative dims, off-buffer
```

All public renderables validate inputs by default. `unsafe: true` skips
validation, matching glyphfit's convention.

---

## 6. Integration

### 6.1 Peer dependencies

```json
{
  "peerDependencies": {
    "@opentui/core": ">=0.2.0",
    "opentui-glyphfit": ">=0.6.0"
  }
}
```

`@opentui/react` is an *optional* peer dep, only required for the `/react`
sub-export. Same model as glyphfit.

### 6.2 What we import from each

From `@opentui/core`:
```ts
import { Renderable, type RenderContext, type RenderableOptions } from "@opentui/core"
import { OptimizedBuffer, RGBA, Timeline } from "@opentui/core"
```

From `opentui-glyphfit`:
```ts
import { drawShapeCells, CANDLE, SPARK, DEPTH, AXIS } from "opentui-glyphfit"
import type { ShapeVector, CharOp } from "opentui-glyphfit"
import { paletteFromHex, samplePaletteInto } from "opentui-glyphfit"
```

That's the entire upstream surface. No native code, no FFI, no Zig.

### 6.3 Glyphfit changes required (companion PR)

Tape depends on three additions to glyphfit, contributed as a separate
v0.6.0 release on that library:

1. **`drawShapeCells(buffer, ops, charset, options?)`** — the new direct
   path. ~30 lines, reuses `compileCharset` and `findBestCharIn`.
2. **Curated charset exports** — `CANDLE`, `SPARK`, `DEPTH`, `AXIS`. All
   subset existing shape data; ~50 lines of declarative table.
3. **Sub-cell builder helpers** — `svFromVerticalFill(top, bottom)` and
   `svFromHorizontalFill(left, right)` for common bar/wick math. Tiny,
   could live in tape, but glyphfit is the right home semantically.

These are the only blocking dependencies on glyphfit. Tape's first release
ships against a glyphfit branch and graduates when 0.6.0 lands.

---

## 7. Performance Characteristics

### 7.1 Targets

| Operation | Target | Rationale |
|---|---|---|
| First render of 120×30 candle chart with 200 bars | < 2 ms | One-shot, allocation amortised over frame |
| Single tick update on same chart (last bar mutates) | < 200 µs | This is the hot path — 5 kHz tick rate headroom |
| 100-row ticker table re-sort | < 1 ms | User-driven, less critical |
| Shimmer animation tick (60 fps) | < 100 µs | Parallel-friendly with chart updates |

### 7.2 Why these are achievable

A single-tick update touches:

- 1 cell for the new last-price marker
- 1–3 cells for the trailing bar (body + wick edges)
- 0–1 cells for the y-axis label if the price crossed a tick boundary

So ~5 cells per update. At ~3 µs per `drawShapeCells` cell (charset match +
drawChar), that's 15 µs of work. The rest of the budget covers data-side
hashing, Renderable scheduling, and the Zig diff. 200 µs is a comfortable
ceiling.

### 7.3 Allocation discipline

- `candleCells` / `sparkCells` / `depthCells` are generators that yield
  one shared mutable `CellOp` instance per frame (caller copies if needed).
- ShapeVectors emitted from cell-math fns are written into a per-renderable
  scratch tuple, not allocated per cell.
- RGBA values for theme colors are pre-resolved at theme construction; no
  `RGBA.fromValues()` in the hot path.
- Sticky-matcher integration is opt-in per renderable; off by default for
  charts (which already have stable cell→glyph mapping by construction).

### 7.4 Bench plan

`bench/` mirrors glyphfit's structure:
- `candle.bench.ts` — 200-bar chart, single-tick update loop
- `sparkline.bench.ts` — 60-point series, full re-render
- `depth.bench.ts` — 50-level book, level-replace update
- `ticker-table.bench.ts` — 100-row sort + redraw

CI gates regressions against pinned numbers, matching `tests/perf.test.ts`
in glyphfit.

---

## 8. Durability and the storage question

The user-raised question — does the TUI consume directly, or is there a
buffer? — is answered as **out of scope for tape, in scope for `tape-store`**.

Tape primitives accept any `AsyncIterable<Tick>` (or similar) as input.
That iterable can be:

- a synthetic generator (testing, demos),
- a direct websocket subscription (simple cases, no replay),
- a `tape-store` client (production: durable ring buffer, multi-consumer).

The split keeps tape lean (no I/O, no SQLite, no networking) and lets
`tape-store` be developed, versioned, and replaced independently. See the
parallel `tape-store/DESIGN.md` (forthcoming).

---

## 9. Measures of Success

### Correctness

- [ ] Candle with `high=99.96, low=99.91` on a 0.05/cell scale renders the
      high as `▆` (top fraction 0.6) and the low as `▃` (bot fraction 0.3),
      not as full blocks.
- [ ] A flat series renders as horizontal bars, not stair-step jitter.
- [ ] DepthLadder bid side fills left-to-right; ask side right-to-left.
- [ ] OptionChain heatmap maps IV monotonically through the configured
      palette with no banding artefacts.
- [ ] All charsets pass glyphfit's existing structural-invariant tests.
- [ ] Cell-math functions are pure: same inputs → same outputs, no mutation
      of arguments.

### Quality

- [ ] Side-by-side comparison vs. asciichart/chartscii/tickrs shows visibly
      smoother candle edges and finer tick resolution.
- [ ] Full 4-panel demo dashboard (candles + ticker + depth + option chain)
      renders at 60 fps with synthetic 1 kHz tick stream.
- [ ] Shimmer on level break is visible but not distracting; defaults
      tuned by eye.

### Integration

- [ ] Drop-in usage: `new Candle(ctx, {…})` works inside any existing
      OpenTUI Box layout with no special wiring.
- [ ] React bindings: `<Candle bars={…} />` works inside any
      `@opentui/react` tree.
- [ ] Zero dependencies beyond `@opentui/core` and `opentui-glyphfit`.
- [ ] `bun test` passes on macOS arm64 and Linux x86_64.
- [ ] TypeScript strict mode clean.

### Performance

- [ ] All §7.1 targets met on M2 MacBook Air at JIT-warm speeds.
- [ ] No allocations in the hot path of `Candle.onTick()` (verified via
      `bun --inspect` heap diff over 10 k ticks).

---

## 10. Implementation Phases

### Phase 1 — Foundations (this milestone)

- Package skeleton (`package.json`, `tsconfig.json`, `bun.lock`).
- `CellOp` and core types in `src/types.ts`.
- Cell-math: `candleCells`, `sparkCells` (pure functions, no Renderable yet).
- Companion glyphfit PR: `drawShapeCells` + `CANDLE`/`SPARK` charsets.
- `Candle` and `Sparkline` `Renderable` subclasses against the new API.
- Bench harness mirroring glyphfit's structure.
- Snapshot tests for cell-math correctness across canonical OHLC fixtures.

### Phase 2 — Streaming & ladders

- `DepthLadder`, `OrderBook` renderables.
- `depthCells` cell-math + `DEPTH` charset.
- Streaming-discipline tests: tick updates must mutate ≤ N cells per tick
  (asserted by counting `drawShapeCells` calls in instrumentation mode).
- `tape-store` v0 spike: shared-memory ring buffer + Bun.serve IPC.

### Phase 3 — Options & heatmaps

- `OptionChain` (strike grid, IV/OI overlay).
- `Heatmap` (generic grid, palette-driven).
- `heatmapCells` cell-math reusing glyphfit's palette helpers.
- Greeks tooltips (composed via `@opentui/core`'s existing tooltip pattern).

### Phase 4 — Tables & axes

- `TickerTable` (dense scrollable rows, sort, filter).
- `AXIS` charset for chart frames and separators.
- React sub-export (`opentui-tape/react`).
- (Animation primitives — `Shimmer`, `Drawer`, etc. — ship in
  [opentui-aestheta] separately and are imported by tape's demo, not by
  the library.)

### Phase 5 — Polish

- Themes (`BLOOMBERG`, `TERMINAL_GREEN`, `SYNTHWAVE`).
- `tape-devtools` overlay (cells/frame, tick latency, sticky stability).
- Starter template (`bun create tape-app`) once API is stable.
- Documentation site mirroring glyphfit's structure.

---

## 11. Risks and Open Questions

- **Sub-cell precision is asymmetric across charsets.** Eighth-blocks give
  8 vertical fractions and 8 horizontal fractions, but the corresponding
  shape data along the *other* axis is binary. For diagonal needs (e.g.
  trend lines on small charts) we may need to enrich the CANDLE charset
  with quarter-blocks. Defer until visible.

- **Theme system scope.** Two competing pulls: ergonomic ("just pass red
  and green") versus expressive (full per-element overrides). Phase 1
  starts ergonomic; expand only when a real consumer asks for it.

- **AsyncIterable vs. push-based subscription.** Iterables compose well
  with Bun's stream APIs but assume one consumer. Charts naturally have
  multiple visualisations of the same stream. Phase 1 accepts both: the
  renderable's `onTick(t)` method is push-style, and a thin
  `attachStream(renderable, iter)` helper handles the iterable case.

- **Depth ladder rounding when book has microcent prices.** Crypto books
  routinely have 4–6 decimal places; visualising a $0.0001 price step on
  a cell grid where each row spans $0.10 needs aggregation. Ladder
  primitives accept a `priceQuantum` option to bucket levels; default
  derived from the visible scale. Worth an explicit design pass before
  Phase 2.

---

## 12. Future direction: Pattern classification + plugin hook

Tape currently renders OHLC bars as glyphs. A future module
`opentui-tape/patterns` will add **pure-function pattern classification**
on top of the same OHLC type — no rendering coupling, no I/O.

Sketch:

```ts
import { classify, type PatternMatch } from "opentui-tape/patterns"

const matches: PatternMatch[] = classify(bar)
// → [
//     { name: "long-legged-doji", confidence: 0.91, bullish: null },
//     { name: "spinning-top-bull", confidence: 0.34, bullish: true },
//   ]
```

Properties:

- **Pure**: `(OHLC | OHLC[]) → PatternMatch[]`. No side effects, no clock,
  no IO. Same input → same output. Easy to test, easy to reuse.
- **Multi-match**: a bar can match multiple patterns at varying confidence
  (e.g. a long-legged doji is also a spinning top with weak signal). Return
  all of them rather than picking one — let the caller decide.
- **Multi-bar progressive**: `classify(bars)` returns multi-bar pattern
  matches (engulfing, three white soldiers, morning star) in addition to
  any single-bar matches in the trailing bar.
- **Documented thresholds**: each classifier exposes its tunable knobs as
  a single `options` object. Sensible defaults; users override when their
  domain (crypto vs equities vs FX) needs different tolerances.
- **Single-bar catalog**: doji, long-legged doji, gravestone doji,
  dragonfly doji, bullish/bearish marubozu, hammer, hanging-man,
  inverted-hammer, shooting-star, bullish/bearish spinning-top.
  Multi-bar catalog: engulfing, harami, piercing line, dark cloud cover,
  three white soldiers / three black crows, morning/evening star.

Hooks for downstream consumers:

1. **Visual differentiation in renderables** — a Renderable subclass that
   wraps `Candle` and overdraws annotations or palette modulations on
   bars whose latest match exceeds a confidence threshold. Pure layer on
   top of tape; doesn't pollute the core renderer.
2. **Plugin system** — a thin registration API for user-supplied
   classifiers, taking the same `(OHLC | OHLC[]) → PatternMatch[]`
   signature. Built-in classifiers and user classifiers run side by side.
3. **PineScript-like DSL** — a much later goal. A small expression
   language compiling to the same `PatternMatch[]` output, so the
   classification pipeline is the unified abstraction. The DSL is
   sugar; the function shape is the contract.

The plugin/DSL surface is intentionally **out of scope for the first
classifier release**. Ship the catalog of built-in classifiers first;
add the registration API once two real consumers (tape's own demo and
one external) prove the function signature.

## 13. Naming and Branding

`tape` evokes the ticker tape — the canonical streaming financial
visualisation, in pre-electronic literal form and post-electronic figurative
form. The package name `opentui-tape` is parallel to `opentui-glyphfit`,
making the dependency relationship visible at a glance. Companion packages
follow the same convention: `tape-store`, `tape-replay`, `tape-devtools`,
`tape-sources/{polygon,coinbase,…}`.
