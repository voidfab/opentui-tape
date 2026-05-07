import type { CellOp, Rect, Scale, SparkTheme } from "../types.ts"
import { priceToRow, validateScale } from "./scale.ts"
import { verticalFill } from "./sv-builders.ts"
import { InvalidRectError } from "../errors.ts"

/**
 * Yield CellOps for a sparkline: one column per data point, eighth-block
 * filled from the bottom of `rect` to the data value.
 *
 * Right-anchored like candles — newest point is at the right edge.
 */
export function* sparkCells(
  series: ReadonlyArray<number>,
  scale: Scale,
  rect: Rect,
  theme: SparkTheme,
): Generator<CellOp, void, undefined> {
  validateScale(scale)
  if (rect.width <= 0 || rect.height <= 0)
    throw new InvalidRectError(`rect dims must be positive, got ${rect.width}x${rect.height}`)

  const scratch: CellOp = {
    x: 0, y: 0,
    sv: [0, 0, 0, 0, 0, 0],
    fg: theme.fg,
    bg: theme.bg,
  }

  const visible = Math.min(series.length, rect.width)
  const start = series.length - visible

  for (let i = 0; i < visible; i++) {
    const v = series[start + i]
    if (v === undefined || !Number.isFinite(v)) continue

    const colX = rect.x + (rect.width - visible) + i
    const yTop = priceToRow(v, scale, rect.height) // fractional row from top

    // Render a single cell at the row containing yTop, with vertical fill
    // from yTop down to the bottom of that cell only. Cells below the
    // value are full blocks; cells above are empty.
    for (let row = 0; row < rect.height; row++) {
      const cellTop = row
      const cellBot = row + 1
      if (yTop >= cellBot) continue          // value is above this cell → empty

      const fillTopInCell = Math.max(0, yTop - cellTop)
      const fillBotInCell = 1
      scratch.sv = verticalFill(fillTopInCell, fillBotInCell)
      scratch.x = colX
      scratch.y = rect.y + row
      scratch.fg = theme.fg
      scratch.bg = theme.bg
      yield scratch
    }
  }
}
