# opentui-tape

Realtime financial visualisations for [OpenTUI]: candles, sparklines, depth
ladders, option chains, and ticker tables — with **sub-cell precision** via
[opentui-glyphfit].

[OpenTUI]: https://github.com/anomalyco/opentui
[opentui-glyphfit]: https://github.com/voidfab/opentui-glyphfit

> Status: **0.1.0 — Phase 1**. Candle and Sparkline ship. Depth, options,
> tables, and animations land across phases 2–4. See [DESIGN.md](./DESIGN.md).

---

## Why

Existing terminal charting tools (asciichart, chartscii, tickrs) round bar
geometry to whole cells. A candle whose high reaches 0.6 of a cell renders
as a full block — same as one reaching 0.99.

`opentui-tape` uses glyphfit's analytically-derived ShapeVector data to map
fractional row coverage to the right eighth-block, quadrant, or half-block:

```
high = 99.96, low = 99.91 (cells span $0.05 each)

            ┃                  ←  no ink (above high)
            ▆                  ←  high reaches 0.6 into this cell
            █                  ←  body fills entirely
            ▃                  ←  low extends 0.3 below
            ┃                  ←  no ink
```

The same precision applies to sparklines, depth bars, and (in upcoming
phases) option-chain heatmaps.

---

## Install

```bash
bun add opentui-tape
```

Peer deps: `@opentui/core >= 0.2.0`, `opentui-glyphfit >= 0.5.0`.

---

## Quick start

```ts
import { createCliRenderer, BoxRenderable } from "@opentui/core"
import { Candle, Sparkline } from "opentui-tape"

const renderer = await createCliRenderer({ exitOnCtrlC: true })
const root = new BoxRenderable(renderer.root.ctx, {
  flexDirection: "column", width: "100%", height: "100%",
})
renderer.root.add(root)

const chart = new Candle(renderer.root.ctx, {
  width: "100%", height: 24,
  barInterval: 60_000,
})
root.add(chart)

stream.on("tick", t => chart.onTick(t))
```

See `demos/desk.ts` for a runnable example with synthetic data
(`bun run demo`).

---

## API

### Renderables

```ts
new Candle(ctx, options)       // streaming OHLC chart
new Sparkline(ctx, options)    // single-row mini chart
new DepthLadder(ctx, options)  // horizontal bid/ask bars per price level
```

Each accepts standard `RenderableOptions` (width/height/flex/etc.) plus a
domain-specific options object. See `src/renderables/*.ts` for the full
shape.

### Cell-math (pure)

For custom rendering, the underlying generators are exported:

```ts
import {
  candleCells, sparkCells,
  horizontalBarCells, depthLadderCells,
  drawShapeCells, CANDLE, SPARK, DEPTH,
} from "opentui-tape"

const ops = candleCells(bars, scale, rect, theme)
drawShapeCells(buffer, ops, CANDLE)
```

Generators reuse a single `CellOp` per yield — zero per-cell allocation.

### Charsets

```ts
import { CANDLE, SPARK, DEPTH } from "opentui-tape/charsets"
```

`CANDLE` and `SPARK` are subsets of glyphfit's BLOCKS shape data.
`DEPTH` adds the left-eighth blocks (`▏▎▍▌▋▊▉█`) which glyphfit does
not ship today — the shape data is declared inline.

---

## Development

```bash
bun install
bun test               # 88 tests (52 unit + 32 visual + 4 screenshot)
bun run typecheck
bun run demo           # synthetic candles + depth ladder + sparkline
                       # hotkeys: q quit · t theme · i interval · r reset
                       #          +/- maxSize · p pause · s save PNG
```

### Visual snapshot tests

`tests/visual/*.visual.test.ts` render `Candle` / `Sparkline` into a real
OpenTUI test buffer (via `@opentui/core/testing`'s `createTestRenderer`)
and snapshot the resulting character grid. Snapshots live in
`tests/visual/__snapshots__/` and serve as a regression net for geometry
(cell placement, body/wick alignment, sub-cell precision) before any
demo run. Update with `bun test --update-snapshots` after intentional
visual changes.

---

## Phase status

| Phase | Status | Includes |
|---|---|---|
| 1 | **shipped** | Candle, Sparkline, cell-math primitives, CANDLE/SPARK charsets |
| 2 | **partial** | DepthLadder + DEPTH charset shipped; OrderBook + tape-store v0 next |
| 3 | planned | OptionChain, Heatmap, Greeks display |
| 4 | planned | TickerTable, Shimmer, Drawer, AXIS charset, React bindings |
| 5 | planned | Themes, devtools overlay, starter template |

See [DESIGN.md](./DESIGN.md) for the full design and rationale.

---

## License

MIT — see [LICENSE](./LICENSE).
