import type { ShapeVector } from "opentui-glyphfit"

/**
 * Build a ShapeVector for ink filling rows `[fillTop, fillBottom]` of a
 * cell. Coordinates are **fractional cell-rows from the top**, so:
 *
 *   verticalFill(0,   1)    → [1,1,1,1,1,1] (full block)
 *   verticalFill(0.5, 1)    → [0,0,0.5,0.5,1,1] (lower half ▄)
 *   verticalFill(0,   0.5)  → [1,1,0.5,0.5,0,0] (upper half ▀)
 *   verticalFill(0,   0.25) → [0.5,0.5,0,0,0,0] (thin upper, matches ▔)
 *   verticalFill(0,   0)    → [0,0,0,0,0,0] (empty)
 *
 * Uses 3-level band quantization (0 / 0.5 / 1) matching glyphfit's
 * BLOCKS shape definitions: each sample band returns
 *   - 1 if the ink fully covers the band
 *   - 0.5 if the ink partially covers the band (boundary lies inside)
 *   - 0 if the ink doesn't reach the band
 *
 * This gives crisp matches against glyphfit's existing block characters
 * (▀, ▄, █, eighth-blocks) and the inline-declared boundary glyphs in
 * CANDLE (▔, ─, │). Continuous band-overlap values produce off-axis
 * SVs that lose to `space` for small partial coverage; the 3-level
 * model snaps cleanly to the nearest discrete glyph.
 */
export function verticalFill(fillTop: number, fillBottom: number): ShapeVector {
  if (fillBottom <= fillTop) return [0, 0, 0, 0, 0, 0]
  const top = bandSample(fillTop, fillBottom, 0,     2 / 6)
  const mid = bandSample(fillTop, fillBottom, 2 / 6, 4 / 6)
  const bot = bandSample(fillTop, fillBottom, 4 / 6, 1)
  return [top, top, mid, mid, bot, bot]
}

/**
 * Build a ShapeVector for ink filling columns `[fillLeft, fillRight]` of a
 * cell. Same convention as `verticalFill` but along the x axis.
 */
export function horizontalFill(fillLeft: number, fillRight: number): ShapeVector {
  if (fillRight <= fillLeft) return [0, 0, 0, 0, 0, 0]
  const left  = bandOverlap(fillLeft, fillRight, 0,   2 / 4)
  const right = bandOverlap(fillLeft, fillRight, 2 / 4, 1)
  return [left, right, left, right, left, right]
}

/**
 * Build a ShapeVector for a "wick" — a thin vertical line through the
 * horizontal centre of the cell, filling rows `[fillTop, fillBottom]`.
 *
 * Renders as a half-block centred on the column axis: contributes equally
 * to left and right samples since the wick lives at x = 0.5.
 */
export function verticalWick(fillTop: number, fillBottom: number): ShapeVector {
  if (fillBottom <= fillTop) return [0, 0, 0, 0, 0, 0]
  const top = bandOverlap(fillTop, fillBottom, 0,   2 / 6) * 0.5
  const mid = bandOverlap(fillTop, fillBottom, 2 / 6, 4 / 6) * 0.5
  const bot = bandOverlap(fillTop, fillBottom, 4 / 6, 1)   * 0.5
  return [top, top, mid, mid, bot, bot]
}

/**
 * Continuous band overlap (0..1) — used by `horizontalFill` and
 * `verticalWick` where smooth coverage matters.
 */
function bandOverlap(fillLo: number, fillHi: number, bandLo: number, bandHi: number): number {
  const lo = Math.max(fillLo, bandLo)
  const hi = Math.min(fillHi, bandHi)
  const overlap = Math.max(0, hi - lo)
  const bandWidth = bandHi - bandLo
  return bandWidth > 0 ? overlap / bandWidth : 0
}

/**
 * 3-level band quantization (0 / 0.5 / 1) matching glyphfit's BLOCKS
 * convention. Used by `verticalFill` so partial body coverage maps
 * cleanly to the nearest discrete block character.
 */
function bandSample(fillLo: number, fillHi: number, bandLo: number, bandHi: number): number {
  const overlapLo = Math.max(fillLo, bandLo)
  const overlapHi = Math.min(fillHi, bandHi)
  const overlap = overlapHi - overlapLo
  if (overlap <= 0) return 0
  const bandWidth = bandHi - bandLo
  if (overlap >= bandWidth - 1e-9) return 1
  return 0.5
}
