import type { Scale } from "../types.ts"
import { InvalidScaleError } from "../errors.ts"

/**
 * Map a price into a fractional row coordinate within `[0, height]`.
 *
 *   priceToRow(scale.max, height) === 0
 *   priceToRow(scale.min, height) === height
 *
 * Out-of-range prices return values outside `[0, height]` — callers clip.
 *
 * The result is **fractional**: a price exactly halfway between two ticks
 * returns row N + 0.5, which is what enables sub-cell wick/body rendering.
 */
export function priceToRow(price: number, scale: Scale, height: number): number {
  const span = scale.max - scale.min
  if (span <= 0) return 0
  const t = (scale.max - price) / span
  return t * height
}

/** Throw if a scale is degenerate (min >= max) or contains non-finite values. */
export function validateScale(scale: Scale): void {
  if (!Number.isFinite(scale.min) || !Number.isFinite(scale.max))
    throw new InvalidScaleError(`scale must be finite, got ${scale.min}..${scale.max}`)
  if (scale.min >= scale.max)
    throw new InvalidScaleError(`scale.min must be < scale.max, got ${scale.min}..${scale.max}`)
}

/**
 * Compute a y-axis scale that snugly fits a price series, with optional
 * symmetric padding (default 5%).
 */
export function autoScale(prices: ReadonlyArray<number>, padding: number = 0.05): Scale {
  let min = Infinity
  let max = -Infinity
  for (const p of prices) {
    if (!Number.isFinite(p)) continue
    if (p < min) min = p
    if (p > max) max = p
  }
  if (min === Infinity) return { min: 0, max: 1 }
  if (min === max) {
    const eps = Math.abs(min) * 0.01 || 1
    return { min: min - eps, max: max + eps }
  }
  const pad = (max - min) * padding
  return { min: min - pad, max: max + pad }
}
