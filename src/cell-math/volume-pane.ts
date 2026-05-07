import type { CellOp, Rect, OHLC, CandleTheme } from "../types.ts"
import { verticalFill } from "./sv-builders.ts"
import { InvalidRectError } from "../errors.ts"

export interface VolumePaneOptions {
  /**
   * Maximum volume that maps to a full-height bar. If omitted, computed
   * from the visible bars (max of any bar's volume). Provide an explicit
   * value to keep the pane stable across frames; let it auto-compute for
   * a "live max" that follows whatever the trailing window contains.
   */
  readonly maxVolume?: number
  /**
   * Render bars whose volume is exactly 0 as a 1-cell stub at the
   * bottom row so the column reads as "present but empty" rather than
   * being indistinguishable from a missing bar. Default false.
   */
  readonly zeroAsStub?: boolean
}

/**
 * Yield CellOps for a column-aligned volume pane.
 *
 * One column per bar, right-anchored (like `Candle`). Bar height is
 * `volume / maxVolume × rect.height`, with sub-cell precision via
 * `verticalFill`. Color follows the candle's bull/bear/doji palette
 * based on the sign of `close - open`.
 *
 * Bars without a `volume` field, or with non-finite volume, are
 * skipped (column stays bg). Bars with `volume === 0` are skipped
 * unless `zeroAsStub` is true.
 *
 * Pure function — same shape as `sparkCells` and `candleCells`. A
 * single mutable scratch CellOp is reused across yields for zero
 * per-cell allocation; consumers MUST consume each yielded op
 * before advancing.
 */
export function* volumePaneCells(
  bars: ReadonlyArray<OHLC>,
  rect: Rect,
  theme: CandleTheme,
  opts: VolumePaneOptions = {},
): Generator<CellOp, void, undefined> {
  if (rect.width <= 0 || rect.height <= 0)
    throw new InvalidRectError(`rect dims must be positive, got ${rect.width}x${rect.height}`)
  if (bars.length === 0) return

  const visible = Math.min(bars.length, rect.width)
  const startBar = bars.length - visible
  const startCol = rect.x + (rect.width - visible)

  const zeroAsStub = opts.zeroAsStub ?? false
  const maxVolume = opts.maxVolume ?? deriveMaxVolume(bars, startBar)
  // No upper bound to scale against and no zero-stub fallback ⇒ nothing
  // to draw. With zeroAsStub on, we still draw stubs at the bottom row
  // for present-but-empty bars even when every bar has volume 0.
  if (!(maxVolume > 0) && !zeroAsStub) return

  const scratch: CellOp = {
    x: 0, y: 0,
    sv: [0, 0, 0, 0, 0, 0],
    fg: theme.bull,
    bg: theme.bg,
  }

  for (let i = 0; i < visible; i++) {
    const bar = bars[startBar + i]!
    const v = bar.volume
    if (v === undefined || !Number.isFinite(v) || v < 0) continue
    if (v === 0 && !zeroAsStub) continue

    const colX = startCol + i
    const fg = barColor(bar, theme)
    scratch.fg = fg

    // Bars grow upward from the bottom of the rect. effectiveYTop is the
    // fractional row index (from the top of the rect) where the bar
    // begins; rows below it are filled, rows above are empty.
    let effectiveYTop: number
    if (v === 0 && zeroAsStub) {
      effectiveYTop = rect.height - 1
    } else if (maxVolume > 0) {
      const ratio = Math.min(1, v / maxVolume)
      effectiveYTop = rect.height * (1 - ratio)
    } else {
      continue
    }

    for (let row = 0; row < rect.height; row++) {
      const cellTop = row
      const cellBot = row + 1
      if (effectiveYTop >= cellBot) continue
      const fillTopInCell = Math.max(0, effectiveYTop - cellTop)
      const fillBotInCell = 1
      scratch.sv = verticalFill(fillTopInCell, fillBotInCell)
      scratch.x = colX
      scratch.y = rect.y + row
      yield scratch
    }
  }
}

function deriveMaxVolume(bars: ReadonlyArray<OHLC>, startBar: number): number {
  let max = 0
  for (let i = startBar; i < bars.length; i++) {
    const v = bars[i]!.volume
    if (typeof v === "number" && Number.isFinite(v) && v > max) max = v
  }
  return max
}

function barColor(bar: OHLC, theme: CandleTheme) {
  if (bar.close > bar.open) return theme.bull
  if (bar.close < bar.open) return theme.bear
  return theme.doji
}
