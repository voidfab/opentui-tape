// ─── Core types ──────────────────────────────────────────────────────────────
export type {
  CellOp, Scale, Rect, Tick, OHLC, DepthLevel, OrderBookSnapshot,
  CandleTheme, SparkTheme,
} from "./types.ts"

// ─── Errors ──────────────────────────────────────────────────────────────────
export { TapeError, InvalidSeriesError, InvalidScaleError, InvalidRectError } from "./errors.ts"

// ─── Direct-shape draw (uses glyphfit charset matching) ──────────────────────
export { drawShapeCells, type DrawTarget } from "./draw.ts"

// ─── Curated charsets ────────────────────────────────────────────────────────
export { CANDLE, CANDLE_BOX, SPARK, DEPTH, AXIS } from "./charsets/index.ts"

// ─── Cell-math (pure) ────────────────────────────────────────────────────────
export {
  candleCells, type CandleStyle, type CandleCellsOptions,
  heikinAshiBars, lineBars, aggregateTicksToRangeBars,
  type LineBarsOptions, type LineBarValue, type RangeBarsOptions,
  sparkCells, lineCells,
  horizontalBarCells, depthLadderCells, transformDepthLevels,
  type DepthTheme, type DepthViewMode, type DepthTransformOptions,
  priceToRow, validateScale, autoScale,
  verticalFill, horizontalFill, verticalWick,
  yAxisTicks, autoPrecision, type YAxisTick, type YAxisOptions,
  xAxisTicks, renderXAxisRow, type XAxisTick, type XAxisOptions,
  volumePaneCells, type VolumePaneOptions,
  heatmapCells, type HeatmapCellsOptions, type HeatmapTheme,
  buildOptionChainSurface,
  type OptionExpiry, type OptionMetric, type OptionQuote,
  type OptionSurface, type OptionSurfaceOptions, type OptionType, type StrikeOrder,
  buildIvolSurface, ivolSurfaceIsoCells, ivolSurfaceRasterPixels, ivolSurfaceRasterProjectionBounds,
  type IvolReferencePrice, type IvolSurface, type IvolSurfaceOptions,
  type IvolRasterCamera, type IvolSurfaceIsoOptions, type IvolSurfaceRasterOptions,
  type IvolSurfaceRasterProjectionBounds, type IvolXAxis, type IvolYAxis,
  rgbaToTerminalCells, terminalRasterCellSize,
  type TerminalRasterCell, type TerminalRasterMode, type TerminalRasterOptions,
} from "./cell-math/index.ts"

// ─── Renderables ─────────────────────────────────────────────────────────────
export { Candle, CandleRenderable, type CandleOptions } from "./renderables/Candle.ts"
export { Sparkline, SparklineRenderable, type SparklineOptions } from "./renderables/Sparkline.ts"
export { LineChart, LineChartRenderable, type LineChartOptions } from "./renderables/LineChart.ts"
export { DepthLadder, DepthLadderRenderable, type DepthLadderOptions } from "./renderables/DepthLadder.ts"
export {
  OrderBook, OrderBookRenderable, type OrderBookOptions,
  type OrderBookTheme, defaultOrderBookTheme, type OrderBookSide, type OrderBookQuote,
} from "./renderables/OrderBook.ts"
export {
  TradeTape, TradeTapeRenderable, type TradeTapeOptions,
  type TradeTapeTheme, defaultTradeTapeTheme,
} from "./renderables/TradeTape.ts"
export {
  YAxis, YAxisRenderable, type YAxisRenderableOptions,
  type YAxisTheme, defaultYAxisTheme,
} from "./renderables/YAxis.ts"
export {
  XAxis, XAxisRenderable, type XAxisRenderableOptions,
  type XAxisTheme, defaultXAxisTheme,
} from "./renderables/XAxis.ts"
export {
  VolumePane, VolumePaneRenderable, type VolumePaneRenderableOptions,
} from "./renderables/VolumePane.ts"
export {
  Chart, ChartRenderable, type ChartOptions, type ChartTheme,
} from "./renderables/Chart.ts"
export {
  Heatmap, HeatmapRenderable, type HeatmapOptions,
  defaultHeatmapTheme,
} from "./renderables/Heatmap.ts"
export {
  OptionChain, OptionChainRenderable, type OptionChainOptions,
  type OptionChainTheme, defaultOptionChainTheme,
  type OptionChainSelection, type OptionChainSelectionSummary,
} from "./renderables/OptionChain.ts"
export {
  IvolSurfaceChart, IvolSurfaceRenderable, type IvolSurfaceChartOptions,
  type IvolRasterCellMode, type IvolSurfaceMode, type IvolSurfaceTheme, defaultIvolSurfaceTheme,
} from "./renderables/IvolSurface.ts"
export {
  InfoBar, InfoBarRenderable, type InfoBarOptions,
  type InfoBarTheme, defaultInfoBarTheme,
  type InfoBarSummary, summarizeBars,
} from "./renderables/InfoBar.ts"

// ─── Themes ──────────────────────────────────────────────────────────────────
export { defaultCandleTheme, defaultSparkTheme, defaultDepthTheme, bloombergTheme } from "./themes/index.ts"

// ─── Frame capture + PNG screenshots ─────────────────────────────────────────
export {
  captureFrame, renderFrameToPng,
  type CapturedFrame, type CapturedCell, type RenderToPngOptions,
} from "./screenshot.ts"

export {
  IV_SURFACE_STOPS,
  ivSurfaceGradient,
  rgbaGradient,
  type RgbStop,
} from "./palettes.ts"

// ─── Pattern classification ──────────────────────────────────────────────────
// Also available as a sub-export at `opentui-tape/patterns` for users who
// want only the classifier without the renderable surface.
export {
  classify, classifyAll,
  type PatternMatch, type ClassifyOptions, type IndexedMatches,
} from "./patterns/index.ts"

// ─── Replay primitives (seeded streams + book evolver + JSONL I/O) ──────────
export {
  seededPrng, gaussianFrom,
  syntheticTicks, take, collect, type SyntheticTicksOptions,
  syntheticBookEvolver, type SyntheticBookOptions, type SyntheticBookEvolver,
  writeTicksJsonl, encodeTicksJsonl,
  readTicksJsonl, decodeTicksJsonl, loadTicksJsonl,
  type ReadTicksJsonlOptions,
  writeBookSnapshotsJsonl, appendBookSnapshotsJsonl,
  encodeBookSnapshotsJsonl, decodeBookSnapshotsJsonl,
  readBookSnapshotsJsonl, loadBookSnapshotsJsonl,
  aggregateTicksToBars, type AggregateTicksOptions,
} from "./replay/index.ts"

// ─── tape-store v0 — durable append-only persistence ────────────────────────
export { TapeStore, type TapeStoreOptions } from "./store/index.ts"

// ─── Perf monitoring ─────────────────────────────────────────────────────────
export { PerfMonitor, type PerfMonitorOptions } from "./perf/index.ts"
export {
  PerfHud, PerfHudRenderable, type PerfHudOptions,
  type PerfHudTheme, defaultPerfHudTheme,
} from "./renderables/PerfHud.ts"
export {
  LivePriceLine, LivePriceLineRenderable, type LivePriceLineOptions,
  type LivePriceLineTheme, defaultLivePriceLineTheme,
} from "./renderables/LivePriceLine.ts"

// ─── Pattern annotation overlay ──────────────────────────────────────────────
export {
  PatternAnnotated, PatternAnnotatedRenderable,
  type PatternAnnotatedOptions, type PatternAnnotatedTheme,
  defaultPatternAnnotatedTheme,
} from "./renderables/PatternAnnotated.ts"
