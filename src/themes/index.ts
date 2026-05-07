import { RGBA } from "@opentui/core"
import type { CandleTheme, SparkTheme } from "../types.ts"
import type { DepthTheme } from "../cell-math/depth.ts"

/**
 * Bloomberg-style default candle theme: orange bull, magenta bear, dim
 * doji, on a black background. Tuned to be legible against most terminal
 * defaults.
 */
export function defaultCandleTheme(): CandleTheme {
  return {
    bull: RGBA.fromValues(0.40, 0.85, 0.55, 1), // green-leaning
    bear: RGBA.fromValues(0.95, 0.35, 0.40, 1), // red-leaning
    doji: RGBA.fromValues(0.65, 0.65, 0.65, 1),
    bg:   RGBA.fromValues(0,    0,    0,    1),
    wick: RGBA.fromValues(0.75, 0.75, 0.75, 1),
  }
}

/** Phosphor-green sparkline default. */
export function defaultSparkTheme(): SparkTheme {
  return {
    fg: RGBA.fromValues(0.30, 0.95, 0.60, 1),
    bg: RGBA.fromValues(0,    0,    0,    1),
  }
}

/**
 * Default depth ladder theme: green bids, red asks, on black.
 * Same hue family as the candle bull/bear so a candle + ladder layout
 * reads as one visual system.
 */
export function defaultDepthTheme(): DepthTheme {
  return {
    bidFg: RGBA.fromValues(0.40, 0.85, 0.55, 1),
    askFg: RGBA.fromValues(0.95, 0.35, 0.40, 1),
    bg:    RGBA.fromValues(0,    0,    0,    1),
  }
}

/** Two-tone Bloomberg orange theme. */
export function bloombergTheme(): CandleTheme {
  return {
    bull: RGBA.fromValues(1.00, 0.55, 0.10, 1),
    bear: RGBA.fromValues(0.55, 0.55, 0.55, 1),
    doji: RGBA.fromValues(0.40, 0.40, 0.40, 1),
    bg:   RGBA.fromValues(0,    0,    0,    1),
    wick: RGBA.fromValues(0.85, 0.85, 0.85, 1),
  }
}
