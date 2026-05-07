# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- `captureFrame(buffer)` and `renderFrameToPng(frame, opts)` —
  exported from `opentui-tape`. Captures any OpenTUI buffer's per-cell
  state (char + fg + bg) and rasterizes block / box-drawing /
  eighth-block / quadrant glyphs to a PNG via `pngjs`. Used by the
  demo's `s` hotkey for reviewable screenshots.
- Demo: `p` to pause / resume tick stream, `s` to save current frame
  as a PNG into `screenshots/` (override directory with
  `TAPE_SCREENSHOT_DIR`).

### Changed
- `Candle` body rendering uses adjacency-aware bridging: body cells
  next to wicks render as `█` instead of `▀`/`▄`, eliminating the
  half-cell gap that previously appeared between body half-blocks
  and wick `│` glyphs. Half-blocks now only appear at the outer
  edges of bars (where no wick is adjacent).
- Demo's synthetic order book: levels now target
  `peak * exp(-decay * level_distance)` with mean-reverting noise,
  giving heavy depth near mid and tapering on wings — closer to a
  realistic book than the previous uniform random walk.

### Added (earlier in CP 6)
- `docs/patterns.md` — shared reference for canonical one-bar
  candlestick patterns: OHLC fixtures, silhouettes, trading-context.
- `tests/visual/one-bar-patterns.visual.test.ts` — full catalog of
  13 one-bar patterns (doji, long-legged doji, gravestone doji,
  dragonfly doji, bullish/bearish marubozu, hammer, hanging man,
  inverted hammer, shooting star, bullish/bearish spinning top)
  with snapshot + geometric-invariant tests for each.
- DESIGN.md §12 — sketch of the future pattern classification module
  (`opentui-tape/patterns`): pure-function classifier, multi-match
  with confidence, plugin hooks, PineScript-like DSL direction.

### Changed
- `THIN_BODY_THRESHOLD` bumped from 0.5 → 1.0 cell rows. All
  sub-cell-height bodies now render as `─` at the body-mid row,
  eliminating alignment-dependent visual jitter where the same
  body height could render as one or two cells depending on its
  position relative to cell boundaries.

### Fixed
- **Wick direction on doji bars (gravestone vs dragonfly).** Removed
  the `MIN_BODY_ROWS` body-clamp that was eating wick territory
  asymmetrically; thin bodies now render as a single `─` cell at the
  body-mid row, leaving wick math untouched. Wicks always extend from
  actual high/low to actual body edges. Gravestone, dragonfly, hammer,
  shooting-star, and long-legged dojis all draw correctly now.
- **Stale ink on y-axis rescale.** `Candle`, `Sparkline`, and
  `DepthLadder` now call `buffer.fillRect` over their rect at the top
  of `renderSelf` to clear stale cells from the previous frame. Adds
  9 new tests (3 rescale + 6 doji-shape snapshots) as regression net.
- `ShapeVector` re-exported from `opentui-tape` types so consumer
  code doesn't have to dual-import from glyphfit.

### Demo
- 1-cell gap between depth ladder and candle/volume column for
  better visual separation when bars push to the right edge.

### Added
- `Candle.setTheme`, `Candle.setBarInterval`, `Sparkline.setTheme`,
  `DepthLadder.setTheme` — runtime overlay/merge methods so the demo
  (and downstream consumers) can swap themes and bucket sizes without
  rebuilding the renderable.
- Demo: title bar + hotkey help bar + theme/interval cycling
  (`t` theme, `i` interval, `r` reset, `+`/`-` maxSize, `q` quit).
  Three theme presets shipped (default, bloomberg, phosphor).
- Box-drawing codepoints in `CANDLE` charset:
  `─` (U+2500) and `│` (U+2502). Closes the matcher gap where thin
  dojis (body fits inside a single cell row at non-integer price→row)
  resolved to `space` instead of a visible glyph.

### Fixed
- Volume sparkline now shares its right edge with the candle. Demo
  layout wraps Candle + Sparkline in a left flex column with the
  DepthLadder as a fixed-width sibling on the right. Adds a strict
  regression test that fails if the two right edges drift apart.
- Thin doji bars (open == close, body entirely inside one cell row)
  now render as `─` (exact match for ShapeVector
  `[0, 0, 0.5, 0.5, 0, 0]`). Previously rendered as nothing.

### Added (Phase 2)
- `DEPTH` charset — left-eighth blocks `▏▎▍▌▋▊▉█` for horizontal bars.
  Shape data declared inline using `buildCharset`'s `[codepoint, sv]`
  form (glyphfit's BLOCKS does not include the left-eighth series).
- `horizontalBarCells(length, row, rect, fg, bg)` — generic horizontal
  bar primitive: N full blocks + an optional fractional trailing cell.
- `depthLadderCells(levels, maxSize, rect, theme)` — per-row horizontal
  bars with bid/ask colouring, auto-scaled to the largest level.
- `DepthLadder` Renderable with `setLevels` / `setMaxSize` methods.
- `defaultDepthTheme()` — bid green / ask red, matched to candle hues.
- Composite visual snapshot test mirroring the demo's full layout.

### Added (Phase 1 polish)
- Visual snapshot tests (`tests/visual/`) using `@opentui/core/testing`.
  Captures Candle and Sparkline char grids at fixed sizes for regression
  detection (7 snapshots).
- `tests/visual/helpers.ts` — `renderToFrame(width, height, attach)`
  utility that runs one frame through a test renderer and returns the
  grid as a string.
- `opentui-aestheta/` sibling monorepo scaffold for animation and
  overlay micro-libraries (Shimmer, Drawer, Toast). No published
  packages yet.
- Demo (`demos/desk.ts`):
  - `q` hotkey for graceful exit.
  - Volume sparkline now advances at the bar interval (constant time)
    so its columns align vertically with the candle columns. Synthetic
    ticks now carry a `size` field; volume is aggregated per bar and
    flushed on bar-roll.

### Changed
- `SPARK` charset reordered so canonical shapes (`█`, `▄`) win
  matcher ties against their 6-sample-resolution-collisions
  (`▇`, `▅`). Visible result: ascending ramps resolve through
  `▂▄▆█` instead of `▂▃▆▇`.
- `DESIGN.md` — Phase 4 no longer includes Shimmer/Drawer; those move
  to `opentui-aestheta` as standalone micro-libraries.

## [0.1.0] — 2026-05-06

Initial release. Phase 1 of the design plan in [DESIGN.md](./DESIGN.md).

### Added

- `CellOp` core type and supporting domain shapes (`OHLC`, `Tick`,
  `Scale`, `Rect`, `DepthLevel`).
- `drawShapeCells(target, ops, charset)` — direct-shape draw helper that
  consumes pre-computed ShapeVectors and dispatches via glyphfit's
  `compileCharset` + `findBestCharIn`. Skips intensity-field sampling.
- `CANDLE` and `SPARK` charsets — curated subsets of glyphfit's BLOCKS
  data, exposed under domain-relevant names.
- Cell-math primitives:
  - `candleCells(bars, scale, rect, theme)` — fractional-row OHLC geometry
    with body/wick split and bull/bear/doji colouring.
  - `sparkCells(series, scale, rect, theme)` — eighth-block sparkline fill.
  - `verticalFill`, `horizontalFill`, `verticalWick` — ShapeVector builders
    for partial-cell coverage.
  - `priceToRow`, `validateScale`, `autoScale` — scale helpers.
- `Candle` and `Sparkline` `Renderable` subclasses with `onTick(tick)` /
  `push(value)` streaming methods that request renders only on visible
  state changes.
- Default and Bloomberg-style themes.
- 38 unit tests across cell-math, scale, sv-builders, and candle geometry.
- Smoke demo: `demos/desk.ts`.
