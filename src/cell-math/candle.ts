import type { RGBA } from "@opentui/core"
import type { CellOp, Rect, Scale, OHLC, CandleTheme, ShapeVector } from "../types.ts"
import { priceToRow, validateScale } from "./scale.ts"
// verticalFill / verticalWick are no longer used by candleCells — we emit
// pre-computed canonical SVs directly so the rendering is crisp regardless
// of how the matcher would round partial-coverage values.
import { InvalidRectError } from "../errors.ts"

/**
 * Bodies shorter than this in cell rows render as `─` (the doji marker).
 * Only true dojis (open == close to within rounding) hit this path; any
 * body with meaningful height uses block-character rendering.
 */
const THIN_BODY_THRESHOLD = 0.1

/**
 * Body cells covering ≥ this fraction of the cell render as `█`. Below
 * this threshold, half-block rendering (`▀` / `▄`) is used based on the
 * body's vertical position within the cell.
 */
const FULL_BLOCK_COVERAGE = 0.85

/**
 * Wick cells covering < this fraction of the cell are skipped — at our
 * resolution a 1-pixel wick fragment is more confusing than helpful.
 * The visual cost is that wicks "round" to the nearest cell boundary at
 * their endpoints; the gain is that wicks always look like clean
 * vertical lines instead of having horizontal caps.
 */
const MIN_WICK_COVERAGE = 0.25

/**
 * Canonical SVs hand-picked so each emits a recognisable glyph through
 * CANDLE without relying on partial-coverage matches. Hardcoding these
 * keeps body and wick rendering visually crisp:
 *
 *   THIN_BODY_SV   → `─`  (true doji)
 *   UPPER_HALF_SV  → `▀`  (body in upper half of cell)
 *   LOWER_HALF_SV  → `▄`  (body in lower half of cell)
 *   FULL_BLOCK_SV  → `█`  (body fills cell)
 *   WICK_SV        → `│`  (any wick cell with substantial coverage)
 */
const THIN_BODY_SV:   ShapeVector = [0,   0,   0.5, 0.5, 0,   0  ]
const UPPER_HALF_SV:  ShapeVector = [1,   1,   0.5, 0.5, 0,   0  ]
const LOWER_HALF_SV:  ShapeVector = [0,   0,   0.5, 0.5, 1,   1  ]
const FULL_BLOCK_SV:  ShapeVector = [1,   1,   1,   1,   1,   1  ]
const WICK_SV:        ShapeVector = [0.5, 0.5, 0.5, 0.5, 0.5, 0.5]

/**
 * Codepoints for the CANDLE_BOX heavy/light variant (`style: "box"`).
 * Multiple of these share identical ShapeVectors, so the matcher cannot
 * pick between e.g. ┃ and │; cells in box mode are emitted with `cp` set
 * directly to bypass the matcher.
 */
const CP_DOJI_HEAVY      = 0x2501 // ━
const CP_BODY_FULL_BOX   = 0x2503 // ┃
const CP_BODY_HALF_BOT   = 0x257b // ╻
const CP_BODY_HALF_TOP   = 0x2579 // ╹
const CP_BODY_OVER_WICK  = 0x257f // ╿  body top, wick bottom
const CP_WICK_OVER_BODY  = 0x257d // ╽  wick top, body bottom
const CP_WICK_FULL       = 0x2502 // │
const CP_WICK_HALF_BOT   = 0x2577 // ╷
const CP_WICK_HALF_TOP   = 0x2575 // ╵
const CP_OHLC_TICK       = 0x2500 // ─

/** Visual style for `candleCells`. Default is `"block"`. */
export type CandleStyle = "block" | "box" | "bar" | "range"

export interface CandleCellsOptions {
  style?: CandleStyle
}

/**
 * Yield CellOps for a series of OHLC bars rendered as candlesticks within
 * `rect`. Bars are placed left-to-right at integer column intervals; each
 * bar occupies one column.
 *
 * Sub-cell precision: body open/close edges and wick high/low extremes
 * are mapped to fractional cell rows so a bar whose high reaches 0.6 of a
 * cell renders the eighth-block `▆` rather than rounding to a full block.
 *
 * Doji bars (open == close, or any body shorter than half a cell row)
 * render as a centered horizontal stripe in the cell containing the body
 * price. Wicks always extend from the actual high/low to the actual body
 * edges, so gravestone / dragonfly / long-legged shapes are all drawn
 * with the correct asymmetric wick geometry.
 *
 * The function reuses one mutable CellOp for all yields (zero per-cell
 * allocation in the hot path). Callers must consume each yield before
 * advancing the iterator.
 */
export function* candleCells(
  bars: ReadonlyArray<OHLC>,
  scale: Scale,
  rect: Rect,
  theme: CandleTheme,
  options: CandleCellsOptions = {},
): Generator<CellOp, void, undefined> {
  validateScale(scale)
  if (rect.width <= 0 || rect.height <= 0)
    throw new InvalidRectError(`rect dims must be positive, got ${rect.width}x${rect.height}`)

  const isBox = options.style === "box"
  const isBar = options.style === "bar" || options.style === "range"

  const scratch: CellOp = {
    x: 0, y: 0,
    sv: [0, 0, 0, 0, 0, 0],
    fg: theme.bull,
    bg: theme.bg,
  }

  // Right-anchor: most recent bar at the rightmost column, older bars scroll left.
  // OHLC bar-chart style needs three cells per bar: open tick, high-low stem,
  // close tick.
  const barWidth = isBar ? 3 : 1
  const visible = Math.min(bars.length, Math.floor(rect.width / barWidth))
  const startBar = bars.length - visible
  const wickFg = theme.wick ?? theme.bull

  for (let i = 0; i < visible; i++) {
    const bar = bars[startBar + i]
    if (bar === undefined) continue
    if (!isFiniteBar(bar)) continue

    const colX = rect.x + (rect.width - visible * barWidth) + i * barWidth
    const fg = candleColor(bar, theme)

    // Actual body edges in cell-row coordinates. The body's TOP-row is
    // the higher price (smaller row number).
    const bodyTopPrice = Math.min(bar.open, bar.close)  // lower price
    const bodyBotPrice = Math.max(bar.open, bar.close)  // higher price
    const yHigh   = priceToRow(bar.high,    scale, rect.height)
    const yLow    = priceToRow(bar.low,     scale, rect.height)
    const yBodyTR = priceToRow(bodyBotPrice, scale, rect.height) // body top row
    const yBodyBR = priceToRow(bodyTopPrice, scale, rect.height) // body bot row

    if (isBar) {
      yield* ohlcBarCells(bar, scale, rect, theme, colX, scratch)
      continue
    }

    const bodyHeightRows = yBodyBR - yBodyTR
    const isThin = bodyHeightRows < THIN_BODY_THRESHOLD
    const bodyMid = (yBodyTR + yBodyBR) / 2

    // ── Pass 1: classify each row as body / wick / empty ────────────────
    // We need the full classification before emitting any cell so body
    // cells can decide whether to bridge with `█` based on whether
    // adjacent rows have ink (body or wick). Without this, body cells
    // using `▀`/`▄` leave a half-cell gap between their "non-ink" half
    // and adjacent `│` wicks — visually the body looks disconnected.
    type CellKind = "empty" | "body-thin" | "body" | "wick"
    const kind: CellKind[] = new Array(rect.height).fill("empty")
    const bodyOverlaps: Array<[number, number] | null> =
      new Array(rect.height).fill(null)

    for (let row = 0; row < rect.height; row++) {
      const cellTop = row, cellBot = row + 1
      if (isThin) {
        if (bodyMid >= cellTop && bodyMid < cellBot) {
          kind[row] = "body-thin"
          continue
        }
      } else {
        const overlap = clipFraction(yBodyTR, yBodyBR, cellTop, cellBot)
        if (overlap !== null) {
          kind[row] = "body"
          bodyOverlaps[row] = overlap
          continue
        }
      }
      const wickTop = clipFraction(yHigh,   yBodyTR, cellTop, cellBot)
      const wickBot = clipFraction(yBodyBR, yLow,    cellTop, cellBot)
      const wickRange = wickTop ?? wickBot
      if (wickRange !== null && (wickRange[1] - wickRange[0]) >= MIN_WICK_COVERAGE) {
        kind[row] = "wick"
      }
    }

    // ── Pass 2: emit cells with adjacency-aware body bridging ───────────
    for (let row = 0; row < rect.height; row++) {
      const k = kind[row]
      if (k === "empty") continue

      const aboveHasInk = row > 0 && kind[row - 1] !== "empty"
      const belowHasInk = row < rect.height - 1 && kind[row + 1] !== "empty"

      delete scratch.cp

      if (k === "body-thin") {
        scratch.sv = [...THIN_BODY_SV] as ShapeVector
        if (isBox) scratch.cp = CP_DOJI_HEAVY
        scratch.fg = fg
      } else if (k === "body") {
        const [bodyTop, bodyBot] = bodyOverlaps[row]!
        const overlapTop = bodyTop - row
        const overlapBot = bodyBot - row
        const coverage = overlapBot - overlapTop
        const coverageMid = (overlapTop + overlapBot) / 2

        if (coverage >= FULL_BLOCK_COVERAGE) {
          // Body fills cell — wick (if any) lives in adjacent cells, not
          // this one. Plain heavy vertical / full block.
          if (isBox) scratch.cp = CP_BODY_FULL_BOX
          scratch.sv = [...FULL_BLOCK_SV] as ShapeVector
        } else if (coverageMid < 0.5) {
          // Body in upper half of cell. The empty bottom-half faces
          // downward — if there's ink below (wick or another body cell),
          // bridge the half-cell gap by filling the cell entirely (block
          // mode) or by emitting the body-over-wick join (box mode).
          if (isBox) {
            scratch.cp = belowHasInk ? CP_BODY_OVER_WICK : CP_BODY_HALF_TOP
            scratch.sv = [...UPPER_HALF_SV] as ShapeVector
          } else {
            scratch.sv = belowHasInk
              ? ([...FULL_BLOCK_SV] as ShapeVector)
              : ([...UPPER_HALF_SV] as ShapeVector)
          }
        } else {
          // Body in lower half of cell. Mirror logic.
          if (isBox) {
            scratch.cp = aboveHasInk ? CP_WICK_OVER_BODY : CP_BODY_HALF_BOT
            scratch.sv = [...LOWER_HALF_SV] as ShapeVector
          } else {
            scratch.sv = aboveHasInk
              ? ([...FULL_BLOCK_SV] as ShapeVector)
              : ([...LOWER_HALF_SV] as ShapeVector)
          }
        }
        scratch.fg = fg
      } else {
        // Wick row. Box mode picks among full / half-top / half-bottom
        // based on whether the adjacent rows are also wick cells:
        //   wick neighbour above + below → │ full
        //   only above is wick           → ╵ wick continues from above (top half)
        //   only below is wick           → ╷ wick continues toward below (bottom half)
        //   isolated                     → │ full (single-cell wick)
        if (isBox) {
          const aboveIsAnyInk = aboveHasInk
          const belowIsAnyInk = belowHasInk
          if (aboveIsAnyInk && belowIsAnyInk) {
            scratch.cp = CP_WICK_FULL
          } else if (aboveIsAnyInk) {
            scratch.cp = CP_WICK_HALF_TOP
          } else if (belowIsAnyInk) {
            scratch.cp = CP_WICK_HALF_BOT
          } else {
            scratch.cp = CP_WICK_FULL
          }
        }
        scratch.sv = [...WICK_SV] as ShapeVector
        scratch.fg = wickFg
      }

      scratch.x = colX
      scratch.y = rect.y + row
      scratch.bg = theme.bg
      yield scratch
    }
  }
}

/**
 * Returns the [lo, hi] sub-range of `[fillTop, fillBot]` (in row units) that
 * falls within `[cellTop, cellBot]`, or null if there's no overlap.
 *
 * Both fill and cell ranges are in fractional rows from the rect top.
 */
function clipFraction(
  fillTop: number, fillBot: number,
  cellTop: number, cellBot: number,
): [number, number] | null {
  const lo = Math.max(fillTop, cellTop)
  const hi = Math.min(fillBot, cellBot)
  if (hi <= lo) return null
  return [lo, hi]
}

function* ohlcBarCells(
  bar: OHLC,
  scale: Scale,
  rect: Rect,
  theme: CandleTheme,
  colX: number,
  scratch: CellOp,
): Generator<CellOp, void, undefined> {
  const fg = candleColor(bar, theme)
  const stemX = colX + 1
  const rightTickX = colX + 2
  const highRow = clampRow(Math.floor(priceToRow(bar.high, scale, rect.height)), rect.height)
  const lowRow = clampRow(Math.floor(priceToRow(bar.low, scale, rect.height)), rect.height)
  const openRow = clampRow(Math.floor(priceToRow(bar.open, scale, rect.height)), rect.height)
  const closeRow = clampRow(Math.floor(priceToRow(bar.close, scale, rect.height)), rect.height)

  for (let row = highRow; row <= lowRow; row++) {
    delete scratch.cp
    scratch.cp = CP_WICK_FULL
    scratch.sv = [...WICK_SV] as ShapeVector
    scratch.x = stemX
    scratch.y = rect.y + row
    scratch.fg = fg
    scratch.bg = theme.bg
    yield scratch
  }

  delete scratch.cp
  scratch.cp = CP_OHLC_TICK
  scratch.sv = [...THIN_BODY_SV] as ShapeVector
  scratch.x = colX
  scratch.y = rect.y + openRow
  scratch.fg = fg
  scratch.bg = theme.bg
  yield scratch

  delete scratch.cp
  scratch.cp = CP_OHLC_TICK
  scratch.sv = [...THIN_BODY_SV] as ShapeVector
  scratch.x = rightTickX
  scratch.y = rect.y + closeRow
  scratch.fg = fg
  scratch.bg = theme.bg
  yield scratch
}

function clampRow(row: number, height: number): number {
  return Math.min(height - 1, Math.max(0, row))
}

function candleColor(bar: OHLC, theme: CandleTheme): RGBA {
  if (bar.close > bar.open) return theme.bull
  if (bar.close < bar.open) return theme.bear
  return theme.doji
}

function isFiniteBar(bar: OHLC): boolean {
  return Number.isFinite(bar.open)
    && Number.isFinite(bar.high)
    && Number.isFinite(bar.low)
    && Number.isFinite(bar.close)
}
