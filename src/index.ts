// ─── Core types ──────────────────────────────────────────────────────────────
export type { CellOp, Scale, Rect, Tick, OHLC, DepthLevel, CandleTheme, SparkTheme } from "./types.ts"

// ─── Errors ──────────────────────────────────────────────────────────────────
export { TapeError, InvalidSeriesError, InvalidScaleError, InvalidRectError } from "./errors.ts"

// ─── Direct-shape draw (uses glyphfit charset matching) ──────────────────────
export { drawShapeCells, type DrawTarget } from "./draw.ts"

// ─── Curated charsets ────────────────────────────────────────────────────────
export { CANDLE, SPARK, DEPTH } from "./charsets/index.ts"

// ─── Cell-math (pure) ────────────────────────────────────────────────────────
export {
  candleCells, sparkCells,
  horizontalBarCells, depthLadderCells, type DepthTheme,
  priceToRow, validateScale, autoScale,
  verticalFill, horizontalFill, verticalWick,
} from "./cell-math/index.ts"

// ─── Renderables ─────────────────────────────────────────────────────────────
export { Candle, CandleRenderable, type CandleOptions } from "./renderables/Candle.ts"
export { Sparkline, SparklineRenderable, type SparklineOptions } from "./renderables/Sparkline.ts"
export { DepthLadder, DepthLadderRenderable, type DepthLadderOptions } from "./renderables/DepthLadder.ts"

// ─── Themes ──────────────────────────────────────────────────────────────────
export { defaultCandleTheme, defaultSparkTheme, defaultDepthTheme, bloombergTheme } from "./themes/index.ts"

// ─── Frame capture + PNG screenshots ─────────────────────────────────────────
export {
  captureFrame, renderFrameToPng,
  type CapturedFrame, type CapturedCell, type RenderToPngOptions,
} from "./screenshot.ts"
