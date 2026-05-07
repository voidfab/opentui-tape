# opentui-tape — Dev Log

Informal running log alongside the formal CHANGELOG. Bullet points,
hurdles, future ideas, things to keep in mind.

---

## 2026-05-06 · Checkpoint 9 — Body-wick adjacency bridging + PNG capture + realistic depth

**The remaining outliers from checkpoint 8**

User flagged 5 candles in the live demo that still looked off. Diagnosis:
small bodies rendered as a single half-block (`▀` or `▄`) in one cell
have a half-cell gap between the body's "non-ink" half and the adjacent
wick `│` (which spans full cell height). Specifically:
  - Body `▀` at cell N → ink in TOP HALF of cell N, empty BOTTOM HALF.
  - Wick `│` at cell N+1 → spans FULL height of cell N+1.
  - Gap: bottom half of cell N (between ▀'s end and the cell boundary).

The wick visually "skips" the body because the body's empty half doesn't
connect to the wick's full-height stroke.

**Fix: adjacency-aware body rendering**

Two-pass approach in `candleCells`:

1. **Pass 1 (classify)**: tag each row as `body-thin` / `body` / `wick` /
   `empty` based on the bar's geometry.
2. **Pass 2 (emit)**: for each non-empty row, look at neighbours and
   decide which glyph to use:
   - True doji body: always `─`.
   - Body cell with coverage ≥ 0.85: `█`.
   - Body in upper half of cell, ink below (wick or another body cell):
     bridge with `█`.
   - Body in lower half of cell, ink above: bridge with `█`.
   - Body in upper half, no ink below (bar's bottom edge): `▀`.
   - Body in lower half, no ink above (bar's top edge): `▄`.
   - Wick cell: `│`.

This means half-blocks (`▀`/`▄`) only appear at the *outer* edges of
bars where there's no wick to connect to. Interior body fragments
always bridge with `█`.

**Trade-off**

Body sizes are now overstated by up to one cell at boundaries. A body
of 0.55 cells straddling cell boundary previously rendered as `▄`+`▀`
(1.0 cells visible, but with a half-cell gap) → now renders as `▄`+`█`
or `█`+`▀` (1.5 cells visible, no gap). The visual continuity wins;
body proportions are roughly right at substantial scales.

Marubozu unchanged (`▄ █ █ █ █ █ █ ▀`) because outer-edge cells stay
half-blocks.

**Realistic depth distribution**

`syntheticBook` in the demo previously used a uniformly-random walk
across all 5 levels (each level fluctuating in `[1, 50]`). Replaced
with a realistic pattern: each level i targets
`peak * exp(-decay * i)` (peak 35, decay 0.45), with mean-reverting
noise. Result: heavy depth at the top of book, tapering exponentially
toward the wings. Book "breathes" but maintains shape.

**PNG screenshot capture (`s` hotkey)**

New `src/screenshot.ts` module:

- `captureFrame(buffer)` — reads `getSpanLines()` from any
  `OptimizedBuffer` and produces a `CapturedFrame` (per-cell char +
  fg + bg).
- `renderFrameToPng(frame, opts)` — rasterizes each cell's glyph
  analytically (block characters, eighth-blocks, quadrants,
  box-drawing `─`/`│`) at configurable pixel dimensions. Writes a
  PNG via `pngjs`. Unsupported codepoints (text glyphs in title/help
  bar) render as bg only — no font dependency.

Demo additions:
  - `p` — pause/resume the synthetic tick stream.
  - `s` — save current frame to `screenshots/tape-<theme>-<timestamp>.png`
    (override directory with `TAPE_SCREENSHOT_DIR`). Title bar flashes
    "saved → <path>" briefly.

**Files impacted (for future revisits)**

| File | Change | Trade-off implication |
|---|---|---|
| `src/cell-math/candle.ts` | 2-pass classify+emit, adjacency bridging | Bodies overstated by up to 1 cell at boundaries — revisit if higher precision is needed via custom non-block glyphs |
| `src/cell-math/sv-builders.ts` | (unchanged this checkpoint, but `verticalFill`/`verticalWick` retained for direct `drawShapeCells` users) | Tape's Candle no longer uses these; downstream consumers may |
| `src/charsets/index.ts` | (unchanged this checkpoint, ▔ already removed in CP 8) | The CANDLE charset is already opinionated; no eighth-blocks emitted by Candle itself |
| `src/screenshot.ts` | NEW — PNG capture and rasterizer | Cell rasterizer is a tape-local copy of glyphfit's geometry; if glyphfit ever exports `rasterizeCell` from its public surface we should DRY |
| `demos/desk.ts` | depth algo + p/s hotkeys + save flash | Demo-only; not exported |
| `package.json` | `pngjs` + `@types/pngjs` added as devDeps | Used by demo and tests; not a runtime dep of consumers |

**Tests**

- 4 new screenshot tests (`tests/screenshot.test.ts`):
  - Frame capture preserves dimensions
  - Frame capture preserves rendered chars (full-block detection)
  - PNG output is a valid PNG of correct dimensions
  - █ cells render with the expected fg colour at the pixel level
- All previous tests still pass.

**Test count**: 88 pass (52 unit + 32 visual/invariant + 4 screenshot).
Typecheck clean.

---

## 2026-05-06 · Checkpoint 8 — Opinionated rendering: half-blocks for bodies, `│` for wicks

**The complaint, revisited**

User's screenshot showed candles with what looked like horizontal "ticks"
or "+" marks superimposed on otherwise-clean wicks. Several bars had
small horizontal block fragments embedded in their wicks at positions
that didn't correspond to any meaningful bar feature. Diagnosis: those
were `▂` and `▔` glyphs — partial-cell wick endpoints rendered with
horizontal-block characters because that's what naturally matched the
band-overlap ShapeVector.

The root issue: at terminal resolution, `▂` (lower 2/8 block) and `▔`
(upper 1/8 block) **read visually as horizontal lines**, indistinguish-
able from `─` or from a body crossbar at a quick glance. When they
appear as wick endpoints, the wick looks like it has a horizontal cap.
When they appear as body fragments, the body looks like it could be
mistaken for a wick fragment. Either way: visually confusing.

**The fix: opinionated rendering**

Trade some geometric precision for clear visual semantics. Each cell
gets exactly one of these glyphs:

| Glyph | Means | When emitted |
|---|---|---|
| `─` | True doji body | `open == close` (body height < 0.1 cell rows) |
| `▀` | Body in upper half of cell | Body cell, coverage center < 0.5 within cell |
| `▄` | Body in lower half of cell | Body cell, coverage center ≥ 0.5 within cell |
| `█` | Body fills cell | Body cell, coverage ≥ 0.85 |
| `│` | Wick | Any wick cell with coverage ≥ 0.25 |
| (empty) | Skipped | Wick cell with coverage < 0.25, or empty cell |

What we lose:
- Sub-cell-precise body sizing. A body covering 25% of a cell renders as
  `▀` (representing 50%), overstating slightly. A body covering 75%
  renders as `▀` too, understating slightly.
- Wick endpoint precision. A wick reaching halfway into a cell renders
  as a full `│`, overstating endpoint by up to half a cell.

What we gain:
- Bodies are unambiguously bodies (filled rectangles).
- Wicks are unambiguously wicks (thin vertical lines).
- No glyph in the chart looks like both at once.
- A small body straddling cells reads as `▄` + `▀` — visually a small
  block, NOT a horizontal mark with caps.

**Implementation changes**

- `candleCells` no longer uses `verticalFill` / `verticalWick` to compute
  SVs. Instead it picks one of five canonical SVs (`─` / `▀` / `▄` /
  `█` / `│`) directly, based on coverage center and threshold tests.
  The matcher then resolves each canonical SV to its exact glyph.
- `▔` removed from CANDLE — was added in checkpoint 7 to fix body
  fragments rounding to space, but with explicit half-block emission
  it's no longer needed and was source of the visual confusion.
- `verticalFill` (3-level quantize) and `verticalWick` (band-overlap)
  remain as exported utilities for users of the lower-level
  `drawShapeCells` API.

**Trade-off discussion**

The user's reference images (long-legged doji, gravestone) show bodies
as horizontal crossbars that extend wider than the wick. At one cell
of horizontal width per bar, we cannot make a body crossbar wider than
a wick — both are 1 cell. So the visual distinction has to come from
glyph shape (block vs line) and color. We now lean on shape + color
fully:
- Body cells: `▀` / `▄` / `█` (filled blocks) in body color.
- Wick cells: `│` (thin line) in wick color.
- True doji: `─` (horizontal stripe) in doji color.

A body straddling a cell boundary reads as `▄` (top cell) + `▀` (bottom
cell) — adjacent half-blocks visually merging into a small block.
Compare to checkpoint-7 rendering of `▂` + `▔` for the same body: those
characters visually look like horizontal lines stacked vertically, not
a coherent block. The new rendering is dramatically more readable.

**Tests / snapshots**

All 84 tests pass; 23 visual snapshots updated. Hammer/spinning-top now
shows `▄` + `▀` body, not `▂` + `▔`. Long-legged doji shows clean
`│ │ │ │ ─ │ │ │ │` (no wick endpoint caps). Marubozu shows
`▄ █ █ █ █ █ █ ▀` (was `▄ █ █ █ █ █ █ ▔`).

`docs/patterns.md` updated to reflect the new glyph semantics.

**Test count**: 84 pass (52 unit + 32 visual/invariant). Typecheck clean.

---

## 2026-05-06 · Checkpoint 7 — Body rendering rewrite: 3-level quantization + ▔ glyph

**Root cause of "─ in weird spots"**

User asked what `─` represents and why it appeared on bars that clearly
have meaningful (non-doji) bodies. Two problems compounded:

1. `THIN_BODY_THRESHOLD = 1.0` (set in checkpoint 6) was way too
   aggressive — *any* body shorter than one full cell row became `─`.
   At realistic price scales most live bars are < 1 cell tall, so the
   chart was full of `─` glyphs that should have been small blocks.
2. `verticalFill` used **band-overlap** (continuous coverage values)
   while glyphfit's BLOCKS use **3-level boundary quantization**
   (0 / 0.5 / 1). The mismatch meant body cells with partial coverage
   produced ShapeVectors that didn't cleanly match any block character
   — the matcher would either return `space` (cell drops out) or pick
   a poor approximation.

**Semantic clarification**

For the record:

- `─` = TRUE doji marker. Only used when `open == close` (body has
  essentially zero height in price terms). It's a horizontal crossbar,
  matching the convention in candlestick charts.
- `▔` (UPPER ONE EIGHTH BLOCK) = thin body fragment at the top of a
  cell, OR a thin wick fragment ending in the top of a cell. Color
  distinguishes the two.
- `▂` (LOWER TWO EIGHTHS BLOCK) = thin body fragment at the bottom of
  a cell, OR a thin wick fragment starting from the bottom of a cell.
- `▀` `▄` `█` `▌` `▐` and the lower-eighth series = body fills.
- `│` = full-cell wick.

A small body straddling two cells now renders as `▂` + `▔` (or `▂` +
`▀`, etc.) — two adjacent partial-cell fragments visually joined into
a small block, semantically distinct from a wick `│`.

**Fix**

1. **Threshold lowered to 0.1** — only essentially-zero-height bodies
   (true dojis, body < 0.1 cell rows) get the `─` marker.
2. **`▔` (U+2594) added to CANDLE** with explicit SV
   `[0.5, 0.5, 0, 0, 0, 0]`. This is the missing "thin upper" glyph;
   without it, body fragments at the top of cells matched nothing
   better than `space`.
3. **`verticalFill` rewritten to use 3-level band quantization** —
   each sample band returns 1 (fully covered), 0.5 (partial / boundary
   in band), or 0 (no coverage). Matches glyphfit's BLOCKS convention
   so partial body coverage maps cleanly to discrete block characters.
4. **Visibility fallback removed** — no longer needed once the SV
   model produces clean discrete values.

**Visual results**

| Pattern | Before (CP 6) | After (CP 7) |
|---|---|---|
| Hammer body | `─` at one cell | `▂` + `▔` straddling two cells |
| Spinning Top body | `─` | `▂` + `▀` |
| Marubozu top edge | `▄` | `▄` (unchanged) |
| Marubozu bottom edge | `▀` | `▔` (more accurate — body covers only 25% of bottom cell) |
| True doji body | `─` | `─` (unchanged) |
| Wick partial at top | `▂` | `▂` (unchanged) |
| Wick partial at bottom | `▀` | `▔` (more accurate) |

**Updated `docs/patterns.md`** — silhouettes match new rendering.
Hammer reference now shows `▂` + `▔` body straddling, not `─`.

**Hurdles**

- Tied distances at 0.5 between several CANDLE entries for "boundary"
  SVs caused some bias toward whichever glyph appears first in the
  charset. The order matters: space first (so empty cells stay empty),
  then `█`/`▀`/`▄` (canonical full/half blocks), then `▔` (newly added
  between `▀` and `▄`), then `─` and `│`. Verified by tracing each
  one-bar pattern manually.
- Wicks still use band-overlap (continuous) — they need the smooth
  partial values to match `▂`/`▔` correctly at the wick endpoints.
  Bodies use 3-level quantize. Two functions (`verticalFill` vs
  `verticalWick`) intentionally use different models.

**Test count**: 84 pass (52 unit + 32 visual/invariant). Typecheck clean.

---

## 2026-05-06 · Checkpoint 6 — One-bar pattern catalog + thin-body consistency

**Bug fix — gravestone vs dragonfly labels were swapped**
- Caught while building the pattern catalog. In checkpoint 5 I had:
  - `gravestone doji` test using `O=C=H=101.5` (body at TOP) — that's
    actually a **dragonfly**.
  - `dragonfly doji` test using `O=C=L=99` (body at BOTTOM) — that's
    actually a **gravestone**.
  The geometry was rendering correctly; the labels in the test names
  were inverted. The README summary I sent in checkpoint 5 inherited
  the same wrong vocabulary. Apologies — fixed now with a shared
  reference doc (`docs/patterns.md`) we can both point at.

**Bug fix — alignment-dependent body rendering**
- A 0.55-cell body straddling cells unevenly (e.g. 0.05 in cell A,
  0.5 in cell B) rendered cleanly only on cell B; cell A's tiny
  0.15 sample-band density rounded to space. Same body height in
  a different price position with 50/50 alignment rendered as two
  clean partial cells. Visually inconsistent — same bar shape
  produces different glyph counts depending on where on the y-axis
  it lands.
- Fix: bumped `THIN_BODY_THRESHOLD` from 0.5 → 1.0. Any body shorter
  than one full cell row now renders as a single `─` cell at the
  body-mid row. Predictable, alignment-independent, semantically
  consistent ("if it's a small body, it's a stripe").
- Trade-off: a body just under one cell (0.95) renders as `─` rather
  than `▇`. The alternative was the alignment jitter described
  above, which the user perceived as illogical pattern shapes.

**Added — comprehensive one-bar pattern catalog**
- `tests/visual/one-bar-patterns.visual.test.ts` covers all 13
  patterns the user listed: doji, long-legged doji, gravestone doji,
  dragonfly doji, bullish/bearish marubozu, hammer, hanging man,
  inverted hammer, shooting star, spinning top (bull and bear).
- Each pattern has a snapshot test (locks the silhouette) **plus**
  a geometric-invariant test where applicable (asserts wick cells
  are above/below body cells using cell-stream filtering, not glyph
  inspection — catches the wick-direction bug at the data level).
- 12 visual snapshots + 7 geometric invariants in this file.
- Hammer/Hanging Man and Inverted Hammer/Shooting Star pairs
  documented as identical silhouettes — the only render difference
  is body colour (bull vs bear). Honest about what we can and
  cannot distinguish at this resolution.

**Added — `docs/patterns.md`**
- Living reference for shared vocabulary. Each of the 13 one-bar
  patterns documented with: canonical OHLC, expected silhouette,
  trading-context interpretation. The catalog tests exercise these
  exact OHLC values, so the reference doc and tests stay in sync.

**Added — DESIGN.md §12 — Pattern classification future direction**
- Sketched the future `opentui-tape/patterns` module: pure-function
  classifier returning `PatternMatch[]` (multi-match, with confidence,
  with bullish/bearish/null label). Multi-bar progressive support.
  Plugin registration via the same function signature. PineScript-like
  DSL as a later sugar layer.
- Explicitly **out of scope** for the first classifier release:
  plugin API and DSL. Ship the built-in catalog first; design the
  registration API once two real consumers prove the shape.

**Hurdles**
- Geometric tests initially all failed because I compared
  `op.fg === defaultCandleTheme().wick` — the helper returns a fresh
  RGBA each call, and `===` is reference equality. Fix: capture
  `THEME` at module scope and reuse. (RGBA value equality would be
  a nice utility upstream in `@opentui/core`; noting for later.)
- The doji-shapes.visual.test.ts file from checkpoint 5 is now empty
  (replaced by the catalog). Sandbox blocks `rm`. Manual delete:
  `tests/visual/doji-shapes.visual.test.ts` and
  `tests/visual/__snapshots__/doji-shapes.visual.test.ts.snap`.

**Test count**: 84 pass (52 unit + 32 visual/invariant). Typecheck clean.

---

## 2026-05-06 · Checkpoint 5 — Wick correctness + stale-ink fix + 1-cell gap

**Bug fix — wick inversion (gravestone vs dragonfly)**
- A doji whose body sits at the top or bottom of its range
  (gravestone: close == high; dragonfly: close == low) was rendering
  with the wrong-direction wick. Root cause: the previous
  `MIN_BODY_ROWS = 0.2` clamp pushed the body region 0.1 rows past
  the actual close price, eating wick territory asymmetrically. For a
  gravestone the lower clamp landed *between* close and low, so the
  body bled down into where the upper wick should have been the only
  visible feature.
- Fix: dropped MIN_BODY_ROWS entirely. `candleCells` now classifies
  bars as "thin" (body < 0.5 cell rows) and renders thin bodies as a
  single `─` cell at the body-mid row, leaving wick math untouched.
  Wicks always extend from the actual high/low to the actual body
  edges (`yBodyTR`/`yBodyBR`), so gravestone, dragonfly, hammer,
  shooting-star, and long-legged shapes are all drawn correctly.
- Added 6 new doji-shape snapshot tests
  (`tests/visual/doji-shapes.visual.test.ts`) — gravestone, dragonfly,
  long-legged, flat, hammer-like, shooting-star — to lock the
  geometry against future regressions.

**Bug fix — stale ink on rescale**
- Symptom: when `autoScale` widened the y-axis range (new local high
  or low arrived), wick cells from the previous frame remained on
  screen. Cells the new frame didn't ink were never overwritten.
- Fix: `Candle`, `Sparkline`, `DepthLadder` now call
  `buffer.fillRect(this.x, this.y, this.width, this.height,
  this.theme.bg)` at the top of `renderSelf`. OpenTUI's per-cell
  diff is correct; the bug was that we relied on it to clear cells
  we had no plan to draw. Filling first, then drawing, gives the
  diff the right baseline.
- Added 3 rescale regression tests
  (`tests/visual/rescale.visual.test.ts`) for each of Candle,
  Sparkline, DepthLadder. Each renders frame A, mutates the data
  in place, renders frame B in the same renderer, and asserts the
  result equals a fresh render of B's data. If stale ink leaks the
  test fails.

**Demo polish**
- Added a 1-cell gap between the depth ladder and the candle/volume
  column via `marginLeft: 1` on the DepthLadder. Easier to read when
  bars are tall enough to push right against the book.
- The composite test now mirrors this layout precisely.

**Removed**
- The bizarre asymmetric body-clamp from `candleCells` is gone — the
  logic is now strictly: thin body → `─` at mid-row, thick body →
  proper block. Wick math is independent and unconditionally uses
  actual price extremes.

**Hurdles**
- The `▌` glyph appearing as part of bull bar wicks was confusing
  while diagnosing — turned out the `verticalWick` density of 0.5
  ties exactly between several CANDLE charset entries and the matcher
  picks the first encountered. Adding `─`/`│` to CANDLE in
  checkpoint 4 already smoothed this; the gravestone/dragonfly fix
  here is a separate, more fundamental bug.
- The naming around `priceToRow` is mildly counter-intuitive (higher
  prices → smaller row indices). Added explicit comments tracking
  the variable meanings (`yBodyTR` = body top in row coords = small
  row number = higher price). Wrong intuition here is what allowed
  the inversion bug to live.

**Known issues / future work**
- *Wicks of partial-cell length sometimes round to half-blocks
  (`▀`, `▄`) when a `│` would be more appropriate.* Caused by ties
  in the matcher between symmetric SVs at distance² ≈ 0.5. Could be
  resolved by reordering CANDLE so `│` precedes `▀`/`▄` when ties
  are likely — but reordering will affect proper-block matches too.
  Defer until we have a richer body-vs-wick distinction in the SV.
- *Composite snapshot still uses 12-wide depth + 1-cell gap = 13
  cells reserved on the right.* Test is over a 40-wide buffer so
  candle/spark take 27 cells. Reasonably representative.

**Test count**: 71 pass (51 unit + 17 visual snapshots + 3 rescale).
Typecheck clean.

---

## 2026-05-06 · Checkpoint 4 — Demo alignment fix + parameter cycling + box-drawing in CANDLE

**Bug fix — volume sparkline alignment**
- The sparkline's right edge no longer drifts past the candle's. Layout
  now uses a left-flex column wrapping `Candle` (flex-grow) and
  `Sparkline` (height 4); the depth ladder is a fixed-width sibling at
  the right. Both candle and sparkline therefore inherit the same
  parent width.
- Added a non-snapshot regression test (`composite.visual.test.ts >
  candle and sparkline share their last column`) that asserts
  `lastInkColumn(candleRow) === lastInkColumn(sparkRow)` — strictly
  enforces the alignment, not just the visual look.

**Bug fix — thin doji rendering**
- Hunting the alignment bug surfaced a real charset issue: a doji whose
  body sits entirely inside one cell row (e.g. price 100 on scale
  99..101 with non-integer `priceToRow`) produces ShapeVector
  `[0, 0, 0.6, 0.6, 0, 0]`. CANDLE had no glyph closer than `space`
  (dist² 0.72 vs `▀`/`▄` at 2.02), so the doji rendered as nothing.
- Added `─` (U+2500, sv `[0, 0, 0.5, 0.5, 0, 0]`) and `│` (U+2502,
  sv `[0.5, 0.5, 0.5, 0.5, 0.5, 0.5]`) to the CANDLE charset.
  Doji bars now render as `─` (exact match), and thin centered wicks
  resolve to `│` instead of the old block-style approximation.
- Box-drawing codepoints aren't in glyphfit's BLOCKS; SVs declared
  inline using glyphfit's existing 0/0.5/1 quantization (same pattern
  as the DEPTH left-eighths from checkpoint 3).
- Updated visual snapshots; the "sub-cell wick precision" test now
  shows `│` glyphs instead of `▀▀` block approximations — a clear
  visual upgrade for free.

**Added — parameter cycling in the demo (glyphfit-style)**
- Title bar (`TextRenderable`) at the top showing current options.
- Help bar at the bottom listing hotkeys.
- Hotkeys:
  - `t` — cycle theme (default → bloomberg → phosphor)
  - `i` — cycle bar interval (250 / 500 / 1000 ms)
  - `r` — reset price walk + clear panels
  - `+` / `-` — adjust depth ladder maxSize (auto by default)
  - `q` — quit
- Three theme bundles defined inline in the demo:
  `default` (green/red on black), `bloomberg` (orange/grey),
  `phosphor` (monochrome green CRT).
- Each bundle covers candle + spark + depth + title/help colours so
  the look swaps consistently across panels.

**Added — `setTheme` / `setBarInterval` methods on Renderables**
- `Candle.setTheme(partial)`, `Sparkline.setTheme(partial)`,
  `DepthLadder.setTheme(partial)` — partial overlay merge, request
  redraw.
- `Candle.setBarInterval(ms)` — change bar bucket size at runtime
  for the `i` hotkey.
- All immutable from outside; current state held privately in the
  Renderable.

**Hurdles**
- The `noUncheckedIndexedAccess` strict flag turned the
  `INTERVALS_MS[idx]` accesses into `number | undefined`, requiring
  `!` non-null assertions where the index is known-valid. Acceptable
  trade-off for the safety guarantee.
- Cleanup: an empty `tests/visual/_debug.ts` is left over from
  diagnosing the alignment bug. Sandbox blocks `rm`. Manual delete
  when convenient — the file is harmless (Bun's `*.test.ts` pattern
  ignores it).

**Test count**: 62 pass (51 unit + 11 visual snapshots). Typecheck clean.

---

## 2026-05-06 · Checkpoint 3 — Phase 2: DepthLadder + DEPTH charset

**Added**
- `DEPTH` charset (`src/charsets/index.ts`) — left-eighth blocks
  `▏▎▍▌▋▊▉█` with shape data declared inline. Glyphfit's BLOCKS does not
  ship the left-eighth series, so the SVs for U+2589, U+258A, U+258B,
  U+258D, U+258E, U+258F are derived locally using glyphfit's existing
  3-level (in/on/out) boundary quantization. `▌` and `█` resolve through
  glyphfit's BLOCKS as before. Charset orders canonical shapes first so
  matcher ties pick the most recognisable codepoint.
- `horizontalBarCells(length, row, rect, fg, bg)` — builds N full blocks
  + an optional fractional trailing cell using `horizontalFill`. Inner
  primitive for any horizontal-bar visualisation (depth, volume profile,
  IV gauges).
- `depthLadderCells(levels, maxSize, rect, theme)` — stacks horizontal
  bars one per row, bid/ask coloured. Auto-scales to the largest level.
  Skips zero-size, NaN, or `maxSize <= 0` inputs.
- `DepthLadder` Renderable with `setLevels` + `setMaxSize` streaming
  methods.
- `defaultDepthTheme()` — bid green / ask red, matching candle bull/bear
  hues so a candle + ladder layout reads as one system.
- 9 new unit tests for `horizontalBarCells` + `depthLadderCells`.
- 3 new visual snapshots for `DepthLadder`.
- New composite visual snapshot mirroring the demo's full layout
  (candle + depth + sparkline under flexbox). One catch-all regression
  net for the demo before any manual run.

**Demo updated**
- Layout now: top row (Candle flex-grow + DepthLadder fixed 18 wide) /
  bottom (Sparkline). Depth ladder updates on every tick from a
  synthetic 5-level book around the current mid (random-walk sizes
  bounded `[1, 50]`).

**Changed**
- `src/index.ts` re-exports the new symbols.
- README test count updated.

**Hurdles**
- One typo'd path during a `Write` call created an accidental nested
  directory `opentui-tape/github.com/aestheta/opentui-tape/...`. The
  sandbox blocked `rm -rf` on the harness side. **Manual cleanup
  needed**: `rm -rf /Users/dk/Developer/+ghq/github.com/aestheta/github.com`
  — that whole subtree contains nothing real.
- Considered upstreaming left-eighth shape data to glyphfit. Decided
  against for this checkpoint: adding entries to BLOCKS would shift
  matcher results for some queries, breaking glyphfit's snapshot tests.
  A clean upstream path would be a new `BLOCKS_BAR` export there
  (additive, no behaviour change). Worth doing once we have a second
  consumer of the charset.

**Known limitations / future ideas**
- *Bid bars grow left-to-right* (same direction as asks). Not yet the
  classical split-mirror layout where bids grow right-to-left from a
  centre axis. Add when we build `OrderBook` (combines two ladders +
  trade tape). Mirror requires either (a) right-eighth shape data
  (Unicode only has `▕` and `▐`, much sparser than left-eighths) or
  (b) reversed cell placement using the same left-eighth charset.
  Plan: option (b) when the time comes.
- *No price labels yet* — DepthLadder shows bars only. Labels need
  `Text` overlays inside the same Box, which is straightforward but
  out of scope for cell-math primitives. Add at OrderBook stage.

**Test count**: 61 pass (50 unit + 11 visual snapshots). Typecheck clean.

---

## 2026-05-06 · Checkpoint 2 — Demo polish + visual tests + aestheta scaffold

**Added**
- `tests/visual/` — visual snapshot tests using `@opentui/core/testing`'s
  `createTestRenderer` + `captureCharFrame`. 7 snapshots across Candle and
  Sparkline. Catches geometry regressions before each demo run.
- `tests/visual/helpers.ts` — `renderToFrame(width, height, attach)` helper
  that boots a test renderer, runs one frame, and returns the char grid.
- Demo (`demos/desk.ts`):
  - `q` hotkey for graceful exit (clears the tick interval, calls
    `renderer.destroy()`, then `process.exit(0)`).
  - Volume sparkline now advances **one column per bar interval** (250 ms)
    rather than per tick (50 ms). Uses a small in-demo aggregator that
    accumulates `tick.size` and flushes on bar-roll. This keeps the
    sparkline columns aligned with the candle columns vertically.
  - Synthetic ticks now carry a `size` so the volume series isn't flat.
- `opentui-aestheta/` monorepo scaffold (workspaces config, README,
  packages/apps/registry directories). No published packages yet — the
  shadcn-style copy-and-own workflow is the long-term goal. `Shimmer` and
  `Drawer` will live here when implemented.

**Changed**
- `SPARK` charset reordered so canonical shapes win matcher ties. At 2×3
  sample resolution several eighth-blocks collapse to identical
  ShapeVectors (`▇ ≡ █`, `▅ ≡ ▄`, `▁ ≡ space`). Previous order made the
  matcher prefer `▇` for fully-covered cells; now `█` wins. Visible in
  the new sparkline snapshots: ascending ramp now resolves as `▂▄▆█`
  rather than `▂▃▆▇`.
- `DESIGN.md` — explicitly moved Shimmer/Drawer to opentui-aestheta in
  Phase 4, removed the open-question about shimmer/sticky interaction
  (no longer in scope here).

**Hurdles**
- Bun's first attempt at running the visual tests recursed into sibling
  projects (`opentui-glyphfit/tests/...`) and hit `EMFILE`. Cause was
  running from the parent directory; resolved by `cd`-ing into the
  package root explicitly. Worth knowing for future test setup —
  Bun's discovery is CWD-rooted.
- `createTestRenderer` is exported from `@opentui/core/testing`, **not**
  the main package entry. The error message ("Export named
  'createTestRenderer' not found") points at the right line but the
  module name is misleading.

**Known limitations / future ideas**
- *Wick rendering at 2×3 sample resolution.* A pure vertical wick has
  ShapeVector `[0.5, 0.5, 0.5, 0.5, 0.5, 0.5]` — symmetric, mid-density
  everywhere. Several characters tie at distance ≈ 1.0 (▀, ▄, ▌, ▐,
  quadrants). Today wicks render as block-style bars rather than thin
  lines. Adding `│` (U+2502) to the CANDLE charset would fix this but
  requires shape data not in glyphfit's BLOCKS today. Workaround:
  visually acceptable for the asciichart aesthetic; revisit when we
  add the AXIS charset (Phase 4) which will introduce box-drawing
  shape data anyway.
- *Eighth-block collisions.* Documented in the SPARK comment block. At
  2×3 resolution the lower-eighth charset has 5 distinct ShapeVectors,
  not 8. Glyphfit could resolve this by going to 2×4 or 3×4 sampling,
  but that's a bigger change scoped out of tape.
- *Demo could show a price/volume composite later* once we have axes
  and labels (Phase 4). For now both panels are floating in their own
  Box children.

**Test count**: 45 pass (38 unit + 7 visual snapshots). Typecheck clean.

---

## 2026-05-06 · Checkpoint 1 — Phase 1 foundations

Initial release. See CHANGELOG for the full inventory.
- DESIGN.md, package skeleton, types, errors.
- `drawShapeCells` (uses glyphfit's public `compileCharset` /
  `findBestCharIn` — no glyphfit changes required for v0.1).
- CANDLE and SPARK charsets via `buildCharset`.
- Cell-math: `verticalFill`, `horizontalFill`, `verticalWick`,
  `candleCells`, `sparkCells`, `priceToRow`, `autoScale`.
- Renderables: `Candle`, `Sparkline` with `onTick`/`push` streaming.
- 38 unit tests across 4 files.
- Smoke demo at `demos/desk.ts`.
