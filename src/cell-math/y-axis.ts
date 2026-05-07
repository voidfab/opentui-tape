import type { Scale } from "../types.ts"
import { validateScale } from "./scale.ts"

/** One tick on a y-axis: row index, the price at that row, and the formatted label. */
export interface YAxisTick {
  readonly row: number
  readonly price: number
  readonly label: string
}

export interface YAxisOptions {
  /** Rows between ticks. Default 4 (matches `cli-candlestick-chart`). */
  readonly spacing?: number
  /** Decimals in the label. `"auto"` picks based on the scale span. */
  readonly precision?: number | "auto"
  /** Total label width; price is right-aligned, padded with spaces. Default 8. */
  readonly width?: number
  /** Force-include the bottom row (height-1) even if not on the spacing grid. */
  readonly includeBottom?: boolean
}

/**
 * Compute y-axis tick positions and formatted labels for a price scale.
 *
 * Row 0 is the top of the rendering area (the highest price). Row
 * `height - 1` is the bottom (the lowest price). Tick prices are
 * linearly interpolated between `scale.max` (row 0) and `scale.min`
 * (row height-1).
 *
 * Pure function — no allocation per tick beyond the returned array.
 * Caller renders by walking the result and emitting label glyphs at
 * each `tick.row`.
 */
export function yAxisTicks(scale: Scale, height: number, opts: YAxisOptions = {}): YAxisTick[] {
  validateScale(scale)
  if (height <= 0) return []
  const spacing = Math.max(1, Math.floor(opts.spacing ?? 4))
  const precision = resolvePrecision(opts.precision, scale.max - scale.min)
  const width = Math.max(1, Math.floor(opts.width ?? 8))
  const includeBottom = opts.includeBottom ?? true
  const denom = Math.max(1, height - 1)
  const span = scale.max - scale.min
  const ticks: YAxisTick[] = []
  for (let row = 0; row < height; row += spacing) {
    const price = scale.max - (row / denom) * span
    ticks.push({ row, price, label: formatPrice(price, precision, width) })
  }
  if (includeBottom) {
    const lastRow = height - 1
    if (ticks.length === 0 || ticks[ticks.length - 1]!.row !== lastRow) {
      ticks.push({ row: lastRow, price: scale.min, label: formatPrice(scale.min, precision, width) })
    }
  }
  return ticks
}

/**
 * Pick a sensible decimal precision based on the price span. Wider
 * scales need fewer decimals to stay legible.
 */
export function autoPrecision(span: number): number {
  if (!Number.isFinite(span) || span <= 0) return 2
  if (span < 0.01) return 5
  if (span < 0.1) return 4
  if (span < 1) return 3
  if (span < 10) return 2
  if (span < 100) return 1
  return 0
}

function resolvePrecision(p: number | "auto" | undefined, span: number): number {
  if (typeof p === "number") return Math.max(0, Math.min(8, Math.floor(p)))
  return autoPrecision(span)
}

function formatPrice(price: number, precision: number, width: number): string {
  return price.toFixed(precision).padStart(width)
}
