import type { RGBA } from "@opentui/core"
import type { ShapeVector } from "opentui-glyphfit"

export type { ShapeVector }

/**
 * One cell's worth of work for the draw layer:
 * a position, a 6-element ShapeVector (ink coverage), and fg/bg colours.
 *
 * Layer-2 cell-math functions yield CellOps; `drawShapeCells` consumes them
 * and turns each into a single `buffer.drawChar` call after charset matching.
 *
 * Cell-math generators reuse one mutable CellOp per emission for zero
 * per-cell allocation — callers MUST consume each yielded op before
 * advancing the iterator.
 *
 * `cp` is an optional explicit Unicode codepoint. When set, `drawShapeCells`
 * draws it directly and skips the charset matcher — used by alternate
 * candle styles (e.g. CANDLE_BOX heavy/light variants) where multiple
 * characters share the same coverage SV but differ in stroke weight.
 */
export interface CellOp {
  x: number
  y: number
  sv: ShapeVector
  fg: RGBA
  bg: RGBA
  cp?: number
  attributes?: number
}

/** A vertical price scale: prices `min..max` map to rows `top..bottom`. */
export interface Scale {
  readonly min: number
  readonly max: number
}

/** A rectangular sub-region of a buffer, in cell coordinates. */
export interface Rect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** Tick-level market data. */
export interface Tick {
  readonly symbol: string
  readonly ts: number
  readonly price: number
  readonly size?: number
  readonly side?: "bid" | "ask" | "trade"
}

/** Aggregated bar (open/high/low/close, optional volume). */
export interface OHLC {
  readonly ts: number
  readonly open: number
  readonly high: number
  readonly low: number
  readonly close: number
  readonly volume?: number
}

/** One side of one price level in an order book. */
export interface DepthLevel {
  readonly price: number
  readonly size: number
  readonly side: "bid" | "ask"
}

/** One timestamped L2 order-book snapshot. */
export interface OrderBookSnapshot {
  readonly ts: number
  readonly symbol?: string
  /** Asks sorted highest-price first; best ask is the last entry. */
  readonly asks: ReadonlyArray<DepthLevel>
  /** Bids sorted highest-price first; best bid is the first entry. */
  readonly bids: ReadonlyArray<DepthLevel>
}

/** Theme overrides for a Candle renderable. */
export interface CandleTheme {
  readonly bull: RGBA
  readonly bear: RGBA
  readonly doji: RGBA
  readonly bg: RGBA
  readonly wick?: RGBA
}

/** Theme overrides for a Sparkline renderable. */
export interface SparkTheme {
  readonly fg: RGBA
  readonly bg: RGBA
}
