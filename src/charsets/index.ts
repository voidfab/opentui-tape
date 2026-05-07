/**
 * Curated charsets for chart primitives.
 *
 * Each charset is a hand-picked subset of glyphfit's analytically-derived
 * shape data, exposed under a domain-relevant name. No new shape derivation
 * happens here — every codepoint resolves through `shapeOf` against
 * glyphfit's built-in tables.
 */

import { buildCharset, type Charset, type ShapeVector } from "opentui-glyphfit"

/**
 * Candle bodies and wicks.
 *
 * Members:
 *   - SPACE for empty cells
 *   - FULL BLOCK + half blocks for body cells
 *   - Lower-eighths (▁▂▃▅▆▇) for fractional top/bottom of body
 *   - Quadrants for body+wick edge cases
 *   - Box-drawing horizontal/vertical (─, │) for thin stripes —
 *     handles the boundary case where a body or wick lives entirely
 *     within the mid-band of a single cell, producing
 *     ShapeVectors like [0, 0, 0.5, 0.5, 0, 0] that have no good
 *     match among the block characters.
 *
 * Box-drawing codepoints aren't in glyphfit's BLOCKS today; their shape
 * vectors are declared inline using the same 0/0.5/1 quantization as
 * glyphfit's existing block data.
 */
const HSTRIPE: ShapeVector = [0,   0,   0.5, 0.5, 0,   0  ] // ─ centered horizontal, mid only
const VSTRIPE: ShapeVector = [0.5, 0.5, 0.5, 0.5, 0.5, 0.5] // │ centered vertical, mid-density everywhere

/**
 * CANDLE charset — a focused vocabulary for candle rendering.
 *
 * `candleCells` emits one of five canonical SVs per cell:
 *   - `─` (HSTRIPE)    — true doji body (open == close)
 *   - `▀` (UPPER_HALF) — body in upper half of cell
 *   - `▄` (LOWER_HALF) — body in lower half of cell
 *   - `█` (FULL)       — body fills cell
 *   - `│` (VSTRIPE)    — wick
 *
 * Eighth-blocks and quadrants remain in the charset for users of the
 * direct `drawShapeCells` API who want finer gradations, but tape's
 * Candle renderable does not emit SVs that match them. The deliberate
 * choice: half-blocks read as bodies, line characters read as wicks,
 * and there's no in-between "eighth-block" that could be mistaken for
 * a horizontal cap on a wick.
 */
export const CANDLE: Charset = buildCharset([
  0x0020,                  // space
  0x2588,                  // █  full
  0x2580,                  // ▀  upper half
  0x2584,                  // ▄  lower half
  0x258c,                  // ▌  left half
  0x2590,                  // ▐  right half
  [0x2500, HSTRIPE],       // ─  horizontal — true doji marker
  [0x2502, VSTRIPE],       // │  vertical   — wick
  0x2581,                  // ▁  lower 1/8 (available for direct drawShapeCells use)
  0x2582,                  // ▂  lower 2/8
  0x2583,                  // ▃  lower 3/8
  0x2585,                  // ▅  lower 5/8
  0x2586,                  // ▆  lower 6/8
  0x2587,                  // ▇  lower 7/8
  0x2596,                  // ▖  lower-left quadrant
  0x2597,                  // ▗  lower-right quadrant
  0x2598,                  // ▘  upper-left quadrant
  0x259d,                  // ▝  upper-right quadrant
  0x259a,                  // ▚  UL + LR
  0x259e,                  // ▞  UR + LL
  0x2599,                  // ▙  UL + LL + LR
  0x259b,                  // ▛  UL + UR + LL
  0x259c,                  // ▜  UL + UR + LR
  0x259f,                  // ▟  UR + LL + LR
])

/**
 * Sparkline charset: lower-eighth blocks ordered so canonical shapes win
 * matcher ties.
 *
 * At 2×3 sample resolution several eighth-blocks collapse to identical
 * ShapeVectors:
 *   ▁ ≡ space   (both [0,0,0,0,0,0])
 *   ▅ ≡ ▄       (both [0,0,0.5,0.5,1,1])
 *   ▇ ≡ █       (both [1,1,1,1,1,1])
 *
 * `findBestCharIn` is stable: the first entry with minimum distance wins.
 * Putting `█` ahead of `▇` (and so on) makes the canonical "biggest block"
 * the default for fully-covered cells.
 */
export const SPARK: Charset = buildCharset([
  0x0020, // space (canonical empty)
  0x2588, // █  full   — wins over ▇ on ties
  0x2587, // ▇  7/8
  0x2586, // ▆  6/8
  0x2584, // ▄  4/8 (lower half) — wins over ▅ on ties
  0x2585, // ▅  5/8
  0x2583, // ▃  3/8
  0x2582, // ▂  2/8
  0x2581, // ▁  1/8 — only kept for completeness; collides with space
])

/**
 * Horizontal depth bar charset: left-eighth blocks for filling cells from
 * the left edge.
 *
 * Glyphfit's BLOCKS does not include the left-eighth series (0x2589..0x258F
 * minus 0x258C), so the ShapeVectors for those codepoints are declared
 * inline. They are derived using glyphfit's existing 3-level (in / on /
 * out) boundary quantization at 2×3 sample resolution.
 *
 * At that resolution, several left-eighths collapse to the same
 * ShapeVector — analogous to the lower-eighth collisions:
 *   ▏ ≡ space        (both [0,0,0,0,0,0])
 *   ▍ ≡ ▌ ≡ ▋        (all  [1,0,1,0,1,0])
 *   ▉ ≡ █            (both [1,1,1,1,1,1])
 *
 * The charset orders canonical shapes first so `findBestCharIn` ties
 * resolve to the most recognisable codepoint.
 */
const LEFT_QUARTER:   ShapeVector = [1, 0,   1, 0,   1, 0  ]  // ▍/▌/▋ (LEFT_HALF)
const LEFT_3Q:        ShapeVector = [1, 0.5, 1, 0.5, 1, 0.5]  // ▊
const LEFT_BOUNDARY:  ShapeVector = [0.5, 0, 0.5, 0, 0.5, 0]  // ▎
const FULL:           ShapeVector = [1, 1, 1, 1, 1, 1]
const EMPTY:          ShapeVector = [0, 0, 0, 0, 0, 0]

export const DEPTH: Charset = buildCharset([
  0x0020,                            // space (canonical empty)
  0x2588,                            // █ full (canonical, from glyphfit)
  [0x258a, LEFT_3Q],                 // ▊ unique
  0x258c,                            // ▌ LEFT_HALF (canonical mid, from glyphfit)
  [0x258e, LEFT_BOUNDARY],           // ▎ unique
  // Collision twins, kept for round-trip codepoint→sv lookups:
  [0x2589, FULL],                    // ▉ ≡ █
  [0x258b, LEFT_QUARTER],            // ▋ ≡ ▌
  [0x258d, LEFT_QUARTER],            // ▍ ≡ ▌
  [0x258f, EMPTY],                   // ▏ ≡ space
])
