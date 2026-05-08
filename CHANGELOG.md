# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed (CP 74 — glyphfit primitive migration)
- Direct ShapeVector cell drawing, chart charsets, and sub-cell ShapeVector
  builders now come from `opentui-glyphfit` v0.6.0. Tape keeps compatibility
  re-exports for existing import paths while the generic implementation lives
  in glyphfit.
- `opentui-glyphfit` peer dependency floor raised to `>=0.6.0`.
- Test scripts now target first-party test globs to avoid Bun discovering
  vendored `_ref` fixtures.

### Added (CP 16 — alpha publish setup)
- New `scripts/build.ts` mirrors `opentui-glyphfit`'s build pipeline:
  ESM-only output via `bun build` with `.ts` import suffixes rewritten
  to `.js`, then `tsc --emitDeclarationOnly` for `.d.ts` siblings (also
  rewritten). `@opentui/core` and `opentui-glyphfit` are marked
  external so consumers provide their own peer at runtime.
- `bun run build` produces `dist/` with the four entry points wired
  in `package.json`'s `exports` map: `.`, `./cell-math`, `./charsets`,
  `./patterns`. Each has both `.js` and `.d.ts` siblings.
- `prepublishOnly` is now scoped to `tests/` so vendored test files
  in `_ref/charting/` don't leak into the publish gate.
- Version bumped to `0.2.0-alpha.0` ahead of first npm publish under
  the `alpha` dist-tag. README's "Status" header (rewritten in CP15)
  already anticipates this version and now matches package.json.
- `package.json` now carries `homepage`, `repository`, `bugs`, and
  `author` so npm picks them up: home and issues link back to
  github.com/voidfab/opentui-tape.
- README embeds `docs/media/demo.gif` via a raw GitHub URL so it
  resolves on the npmjs.com landing page (where relative links to
  paths outside the published `files` list would 404). The GIF
  itself is committed to the repo for GitHub viewing but excluded
  from the npm tarball via the `files` allow-list — tarball stays
  167 KB.

### Added (CP 15 — Phase 2.5 chrome pass: Y-axis, X-axis, InfoBar, VolumePane, Chart)
- New cell-math primitives:
  - `yAxisTicks(scale, height, options)` → `{ row, price, label }[]`.
    Linearly interpolates prices between `scale.max` (row 0) and
    `scale.min` (row height-1). Tick spacing, label width, and decimal
    precision are tunable; precision `"auto"` picks decimals by span.
    `autoPrecision(span)` is exported for consumers building their own
    axis chrome.
  - `xAxisTicks(bars, width, options)` → `{ col, ts, label }[]`.
    Right-anchors ticks against the trailing bar (matching `Candle`'s
    layout). Auto-format picks `time` (HH:MM) for intra-day intervals
    and `date` (Mon DD) for daily+. Custom formatters supported.
  - `renderXAxisRow(ticks, width)` produces a single-row label string.
    Handles right-edge clamp (shifts label left) and collisions
    (drops later ticks). Useful for one-shot rendering or testing
    without driving a Renderable.
- New `YAxis` Renderable. Right-aligned price labels at the configured
  tick spacing plus a `│` connector on the right edge. Sized as a
  column to the left of a `Candle`; share the same `Scale` to keep
  tick prices aligned with bar rendering. `labelWidth=0` falls back
  to a connector-only column.
- New `XAxis` Renderable. One-row time/date labels at the bottom of
  the chart. `tickCount` controls density (default 3 — start, mid,
  end). Locale-aware formatting via `Intl.DateTimeFormat`. Custom
  formatters supported.
- New `InfoBar` Renderable. One-row summary: symbol, last price
  (sign-tinted), arrow (↑ / ↓ / ·), absolute change, pct change, H,
  L, optional volume. Auto-suffixes volume (K / M / B). Truncates
  from the right when narrower than the formatted line. Hides the
  volume field when no bar carries volume.
- New helper: `summarizeBars(symbol, bars)` → `InfoBarSummary`. Pure
  pre-aggregation pass for callers that want to override the defaults
  (session anchors, custom volume scaling, etc.). Pass the result via
  `InfoBar.setSummary(...)` to bypass the default reduction.
- New cell-math primitive: `volumePaneCells(bars, rect, theme, options)`
  → generator of CellOps. One column per bar, right-anchored to match
  the candle. Bar height = `volume / maxVolume × rect.height` with
  sub-cell precision via `verticalFill`. Bar colour follows the candle
  bull/bear/doji palette based on the sign of `close - open`.
  `maxVolume` auto-derives from the visible window when not set;
  `zeroAsStub` opts in to bottom-row stubs for present-but-empty bars.
- New `VolumePane` Renderable. Replaces the demo's previous
  `Sparkline`-based volume display. Designed for use cases where
  column alignment with the candle matters (pattern analysis, volume
  confirmation). For un-aligned smoothing-over-time, prefer
  `Sparkline`.
- New composite `Chart` Renderable wires Candle, YAxis, XAxis, InfoBar,
  VolumePane, and PatternAnnotated together with a single constructor.
  Layout knobs (`showInfoBar`, `showAnnotation`, `showYAxis`,
  `showXAxis`, `showVolume`, `yAxisWidth`, `volumeHeight`) toggle each
  sub-pane independently; sub-renderables are exposed as readonly
  fields on the chart so consumers can reach in for advanced tweaks.
  Per-frame `renderSelf` re-pulls the candle's effective scale into
  the y-axis so labels stay accurate as the auto-scale shifts and
  when the parent rect resizes (autofit-on-resize works for free).
- New `demos/chart.ts` (`bun run demo:chart`) shows the composite
  drop-in path: a Chart constructor + an `onTick` loop, no manual
  flexbox.
- `Candle.onTick(tick)` now accumulates `tick.size` into the trailing
  bar's `volume` field. Bars carry summed volume from open through
  close on bar-roll. Pre-existing OHLC-only bars are unaffected.
- `Candle.getScale()` exposes the currently effective price scale
  (explicit or auto-derived) so paired Renderables can mirror it
  without reaching into private state.
- Demo wires the new chrome above, to the left, and below the candle:
  InfoBar at the top, Y-axis column (9 wide) to the left with spacer
  rows aligning to the annotation, candle, volume, and X-axis rows;
  X-axis at the bottom of the chart column. The `Sparkline`-based
  volume sub-pane is replaced with the new column-aligned `VolumePane`.
  Theme cycle now syncs InfoBar bull/bear to the candle palette,
  tints axis labels to the theme `help` colour, and mirrors the
  candle palette into the volume pane.
- Tests: 39 new unit tests across `yAxisTicks`/`autoPrecision`/
  `xAxisTicks`/`renderXAxisRow`/`volumePaneCells`; 25 new visual
  snapshots across `tests/visual/y-axis.visual.test.ts`,
  `tests/visual/x-axis.visual.test.ts`,
  `tests/visual/info-bar.visual.test.ts`,
  `tests/visual/volume-pane.visual.test.ts`, and
  `tests/visual/chart.visual.test.ts` (composite). 260 pass (was
  182, +78 new). 74 snapshots, typecheck clean.

### Changed (CP 14 — liquid-market continuity in non-gap fixtures)
- Multi-bar fixtures for **engulfing**, **harami**, **soldiers /
  crows**, **three inside up/down**, **three outside up/down**, and
  **tweezer** now use `bar[N+1].open == bar[N].close`. The exit
  price of one bar is the entry price of the next — what real
  candlestick charts show in liquid, efficient markets. Snapshots
  are visibly cell-aligned at the body-touch row.
- Fixtures for patterns that are *defined* by gaps (piercing line,
  dark cloud cover, kicker, morning/evening star, morning/evening
  doji star, abandoned baby) intentionally retain the gap their
  definition requires.
- 3 new geometric-invariant tests in
  `tests/visual/multi-bar-patterns.visual.test.ts`:
  - bullish-harami: B.open price equals A.close price (numeric).
  - three-white-soldiers: B.open == A.close && C.open == B.close.
  - three-inside-up: bar A's body bottom row == bar B's body bottom
    row (cell-level alignment).
- `docs/patterns.md` updated:
  - new "Liquid-market continuity" section in Conventions.
  - OHLC tables for the 12 affected patterns updated.
- All 22 multi-bar snapshots regenerated.

### Added (CP 13 — `classifyAll` + `PatternAnnotated` overlay)
- `classifyAll(bars, options?)` — pure function that walks the bar
  series and returns every indexed match (`{ index, matches[] }`).
  Cost is O(n) where each step's classify is O(1) (max 3-bar
  trailing window).
- `IndexedMatches` type exported from the patterns module.
- New `PatternAnnotated` Renderable in `src/renderables/PatternAnnotated.ts`.
  Wraps a Candle's bar series and renders a 1-row overlay above
  it: each bar column whose top match exceeds `confidenceFloor`
  shows a bias glyph (▲ bullish / ▼ bearish / ◆ neutral). Default
  confidence floor 0.50, tunable via constructor / `setConfidenceFloor`.
- `defaultPatternAnnotatedTheme()` and `PatternAnnotatedTheme` /
  `PatternMarker` types exported from the package root.
- New `tests/visual/pattern-annotated.visual.test.ts` — 4 snapshot
  fixtures (engulfing bull/bear, doji neutral, morning-star) plus
  2 behavioural tests (low-confidence suppression, `getMatches`
  reflects the bar series).
- Demo (`demos/desk.ts`): `PatternAnnotated` row sits above the
  Candle, syncs theme colours on theme cycle, clears on `r`
  reset, updates on each bar-roll alongside the title-bar tag.
- Helper change: `tests/visual/helpers.ts` and `rescale.visual`
  now prepend a `\n` to the captured frame so the first row sits
  on its own line in the snapshot output. Aligns every row to
  column 0 visually for byte-for-byte snapshot review. All 49
  visual snapshots regenerated.
- `bun test` scoped to `tests/` in `package.json` so Bun no
  longer discovers vendored test files in `_ref/`.

### Changed (CP 12 — multi-bar snapshot layout)
- Multi-bar visual fixtures now use `BAR_WIDTH = 1, GUTTER = 1`
  (one cell per bar, one cell of breathing room) so adjacent
  bars are visually adjacent. Previous `BAR_WIDTH = 5` with
  right-anchored single bars left 4 cells of dead space left
  of every bar, making transitions hard to read.
- Each multi-bar snapshot now derives its scale from its own
  bar prices via `autoScale` with 5% padding. Snapshots fill
  ~90% of available height regardless of pattern. Per-pattern
  scale overrides removed from the test fixtures.
- `HEIGHT` bumped from 13 to 15 in the multi-bar suite for
  more vertical resolution.
- All 22 multi-bar snapshots regenerated. No classifier or
  rendering changes — the cell-math was already correct.

### Added (CP 11 — full pattern catalog from SVG audit + live demo classifier)
- 12 new patterns added to the classifier (full SVG reference set):
  - `bullish-kicker`, `bearish-kicker` — gap-on-advance-side reversal.
  - `tweezer-top`, `tweezer-bottom` — matching highs / lows two-bar
    reversal. Tunable via new `tweezerTolerance` option in
    `ClassifyOptions` (default 0.10).
  - `morning-doji-star`, `evening-doji-star` — variant where the
    middle bar is a doji. Returned in addition to `morning-star` /
    `evening-star` for the same fixture.
  - `bullish-abandoned-baby`, `bearish-abandoned-baby` — strictest
    doji-star variant: the doji's *full range* (incl. wicks) gaps
    on both sides.
  - `three-inside-up`, `three-inside-down` — confirmed-harami
    three-bar pattern.
  - `three-outside-up`, `three-outside-down` — confirmed-engulfing
    three-bar pattern.
- 12 new visual snapshot fixtures + matching unit tests (24 new
  unit tests). Total: 26 named patterns. Total tests: 169 pass.
- `Candle.getBars()` — read-only snapshot of the live bar series.
  Lets consumers (and the demo) call `classify()` on the live
  stream without re-implementing tick aggregation.
- Demo: live pattern detection in the title bar. On every bar-roll,
  the demo runs `classify(finalizedBars)` and shows the top match
  (e.g. `▲ bullish-engulfing 0.78`). Title fg colour is tinted to
  match the bullish/bearish/neutral bias so the bias is visible at
  a glance.
- `docs/patterns.md` extended with the 12 new patterns and the
  `tweezerTolerance` option.

### Added (CP 10 — pattern classifier)
- `classify(input, options?)` — pure-function candle pattern
  classifier exported from `opentui-tape` and from a new
  `opentui-tape/patterns` sub-export. Accepts an `OHLC` or
  `OHLC[]`; returns `PatternMatch[]` sorted by descending
  confidence. Multi-match (a sequence may produce several named
  patterns), tunable thresholds via `ClassifyOptions`.
- Single-bar catalog: doji, long-legged-doji, gravestone-doji,
  dragonfly-doji, bullish/bearish-marubozu, hammer, hanging-man,
  inverted-hammer, shooting-star, bullish/bearish-spinning-top.
- Multi-bar catalog: bullish/bearish-engulfing,
  bullish/bearish-harami, piercing-line, dark-cloud-cover,
  three-white-soldiers, three-black-crows, morning-star,
  evening-star.
- `tests/patterns.test.ts` — 36 unit tests covering each named
  pattern, the public API surface (purity, sorting, custom
  thresholds), and the negative cases for engulfing / harami /
  piercing-line / soldiers / morning-star.
- `tests/visual/multi-bar-patterns.visual.test.ts` — 10 snapshot
  fixtures + 4 cell-stream geometric invariants. OHLC values
  match the classifier unit tests so a silhouette change
  surfaces in both suites.
- Multi-bar section added to `docs/patterns.md` with the
  canonical OHLC tables and classifier API summary.

### Added (CP 9)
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
