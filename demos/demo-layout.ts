import {
  BoxRenderable,
  TextRenderable,
  RGBA,
  type CliRenderer,
} from "@opentui/core"
import {
  Candle,
  InfoBar,
  LineChart,
  LivePriceLine,
  OrderBook,
  PatternAnnotated,
  PerfHud,
  PerfMonitor,
  TradeTape,
  VolumePane,
  XAxis,
  YAxis,
} from "../src/index.ts"
import {
  SourceDiagnosticsPanelRenderable,
} from "./source-diagnostics-panel.ts"
import type { DemoSourceSummary } from "./source-diagnostics.ts"
import type {
  CandleTheme,
  DepthTheme,
  LivePriceLineTheme,
  OrderBookTheme,
  PatternMatch,
  PerfHudTheme,
  TradeTapeTheme,
} from "../src/index.ts"

export const Y_AXIS_WIDTH = 9
export const VOLUME_HEIGHT = 4
export const TRADE_TAPE_HEIGHT = 8
export const BAR_INTERVAL_MS = 500

export interface ThemeBundle {
  readonly name: string
  readonly candle: CandleTheme
  readonly depth: DepthTheme
  readonly title: RGBA
  readonly help: RGBA
}

function rgb(r: number, g: number, b: number): RGBA {
  return RGBA.fromValues(r / 255, g / 255, b / 255, 1)
}

export const DEFAULT_THEME: ThemeBundle = {
  name: "default",
  candle: {
    bull: RGBA.fromValues(0.40, 0.85, 0.55, 1),
    bear: RGBA.fromValues(0.95, 0.35, 0.40, 1),
    doji: RGBA.fromValues(0.65, 0.65, 0.65, 1),
    bg: RGBA.fromValues(0, 0, 0, 1),
    wick: RGBA.fromValues(0.75, 0.75, 0.75, 1),
  },
  depth: {
    bidFg: RGBA.fromValues(0.40, 0.85, 0.55, 1),
    askFg: RGBA.fromValues(0.95, 0.35, 0.40, 1),
    bg: RGBA.fromValues(0, 0, 0, 1),
  },
  title: RGBA.fromValues(0.85, 0.85, 0.85, 1),
  help: RGBA.fromValues(0.55, 0.55, 0.55, 1),
}

export const BLOOMBERG_THEME: ThemeBundle = {
  name: "bloomberg",
  candle: {
    bull: RGBA.fromValues(1.00, 0.55, 0.10, 1),
    bear: RGBA.fromValues(0.55, 0.55, 0.55, 1),
    doji: RGBA.fromValues(0.40, 0.40, 0.40, 1),
    bg: RGBA.fromValues(0, 0, 0, 1),
    wick: RGBA.fromValues(0.85, 0.85, 0.85, 1),
  },
  depth: {
    bidFg: RGBA.fromValues(1.00, 0.55, 0.10, 1),
    askFg: RGBA.fromValues(0.55, 0.55, 0.55, 1),
    bg: RGBA.fromValues(0, 0, 0, 1),
  },
  title: RGBA.fromValues(1.00, 0.55, 0.10, 1),
  help: RGBA.fromValues(0.65, 0.45, 0.20, 1),
}

export const PHOSPHOR_THEME: ThemeBundle = {
  name: "phosphor",
  candle: {
    bull: RGBA.fromValues(0.30, 0.95, 0.60, 1),
    bear: RGBA.fromValues(0.10, 0.45, 0.30, 1),
    doji: RGBA.fromValues(0.20, 0.65, 0.40, 1),
    bg: RGBA.fromValues(0, 0.04, 0.02, 1),
    wick: RGBA.fromValues(0.50, 0.95, 0.65, 1),
  },
  depth: {
    bidFg: RGBA.fromValues(0.30, 0.95, 0.60, 1),
    askFg: RGBA.fromValues(0.10, 0.55, 0.35, 1),
    bg: RGBA.fromValues(0, 0.04, 0.02, 1),
  },
  title: RGBA.fromValues(0.50, 0.95, 0.65, 1),
  help: RGBA.fromValues(0.30, 0.65, 0.40, 1),
}

export const PRO_THEME: ThemeBundle = {
  name: "pro",
  candle: {
    bull: rgb(8, 153, 129),       // color.teal
    bear: rgb(242, 54, 69),       // color.red
    doji: rgb(178, 181, 190),     // color.silver
    bg: rgb(54, 58, 69),          // color.black
    wick: rgb(120, 123, 134),     // color.gray
  },
  depth: {
    bidFg: rgb(76, 175, 80),      // color.green
    askFg: rgb(255, 152, 0),      // color.orange
    bg: rgb(54, 58, 69),          // color.black
  },
  title: rgb(255, 255, 255),      // color.white
  help: rgb(178, 181, 190),       // color.silver
}

export const DESK_THEMES = [DEFAULT_THEME, BLOOMBERG_THEME, PHOSPHOR_THEME, PRO_THEME] as const
export const REPLAY_THEMES = [DEFAULT_THEME, PHOSPHOR_THEME, PRO_THEME] as const

export function livePriceLineThemeFor(theme: ThemeBundle): LivePriceLineTheme {
  return {
    line: theme.candle.bull,
    label: theme.candle.bg,
    labelBg: theme.candle.bull,
    bg: theme.candle.bg,
  }
}

export interface DemoLayoutOptions {
  readonly symbol: string
  readonly barIntervalMs?: number
  readonly perfMaxEvents?: number
  readonly sourceSummary?: DemoSourceSummary
  readonly sourceSummaryWidth?: number
}

export interface DemoLayout {
  readonly root: BoxRenderable
  readonly title: TextRenderable
  readonly infoBar: InfoBar
  readonly yAxis: YAxis
  readonly annotation: PatternAnnotated
  readonly candlePane: BoxRenderable
  readonly candle: Candle
  readonly lineChart: LineChart
  readonly livePriceLine: LivePriceLine
  readonly volume: VolumePane
  readonly xAxis: XAxis
  readonly book: OrderBook
  readonly tradeTape: TradeTape
  readonly help: TextRenderable
  readonly sourcePanel: SourceDiagnosticsPanelRenderable | null
  readonly perfMonitor: PerfMonitor
  readonly perfHud: PerfHud
}

export function createDemoLayout(renderer: CliRenderer, opts: DemoLayoutOptions): DemoLayout {
  const barIntervalMs = opts.barIntervalMs ?? BAR_INTERVAL_MS

  const root = new BoxRenderable(renderer.root.ctx, {
    id: "root",
    flexDirection: "column",
    width: "100%",
    height: "100%",
    backgroundColor: RGBA.fromValues(0, 0, 0, 1),
    padding: 1,
  })
  renderer.root.add(root)

  const title = new TextRenderable(renderer.root.ctx, {
    id: "title",
    width: "100%",
    height: 1,
    content: "",
  })
  root.add(title)

  const infoBar = new InfoBar(renderer.root.ctx, {
    id: "infoBar",
    width: "100%",
    height: 1,
    symbol: opts.symbol,
    bars: [],
  })
  root.add(infoBar)

  const contentRow = new BoxRenderable(renderer.root.ctx, {
    id: "contentRow",
    flexDirection: "row",
    width: "100%",
    flexGrow: 1,
    marginTop: 1,
  })
  root.add(contentRow)

  const yAxisCol = new BoxRenderable(renderer.root.ctx, {
    id: "yAxisCol",
    flexDirection: "column",
    width: Y_AXIS_WIDTH,
    height: "100%",
  })
  contentRow.add(yAxisCol)

  const yAxisAnnoSpacer = new BoxRenderable(renderer.root.ctx, {
    id: "yAxisAnnoSpacer",
    width: "100%",
    height: 1,
  })
  yAxisCol.add(yAxisAnnoSpacer)

  const yAxis = new YAxis(renderer.root.ctx, {
    id: "yAxis",
    width: "100%",
    flexGrow: 1,
    scale: { min: 99.5, max: 100.5 },
    tickSpacing: 4,
    precision: "auto",
    labelWidth: Y_AXIS_WIDTH - 1,
  })
  yAxisCol.add(yAxis)

  const yAxisVolSpacer = new BoxRenderable(renderer.root.ctx, {
    id: "yAxisVolSpacer",
    width: "100%",
    height: VOLUME_HEIGHT,
  })
  yAxisCol.add(yAxisVolSpacer)

  const yAxisXAxisSpacer = new BoxRenderable(renderer.root.ctx, {
    id: "yAxisXAxisSpacer",
    width: "100%",
    height: 1,
  })
  yAxisCol.add(yAxisXAxisSpacer)

  const chartCol = new BoxRenderable(renderer.root.ctx, {
    id: "chartCol",
    flexDirection: "column",
    flexGrow: 1,
    height: "100%",
  })
  contentRow.add(chartCol)

  const annotation = new PatternAnnotated(renderer.root.ctx, {
    id: "annotation",
    width: "100%",
    height: 1,
    bars: [],
    confidenceFloor: 0.50,
  })
  chartCol.add(annotation)

  const candlePane = new BoxRenderable(renderer.root.ctx, {
    id: "candlePane",
    position: "relative",
    width: "100%",
    flexGrow: 1,
  })
  chartCol.add(candlePane)

  const candle = new Candle(renderer.root.ctx, {
    id: "candle",
    width: "100%",
    height: "100%",
    barInterval: barIntervalMs,
  })
  candlePane.add(candle)

  const lineChart = new LineChart(renderer.root.ctx, {
    id: "lineChart",
    position: "absolute",
    top: 0,
    left: 0,
    width: "100%",
    height: "100%",
    zIndex: 2,
    data: [],
  })
  lineChart.visible = false
  candlePane.add(lineChart)

  const livePriceLine = new LivePriceLine(renderer.root.ctx, {
    id: "livePriceLine",
    position: "absolute",
    top: 0,
    left: 0,
    width: "100%",
    height: "100%",
    zIndex: 10,
    price: null,
    scale: null,
  })
  candlePane.add(livePriceLine)

  const volume = new VolumePane(renderer.root.ctx, {
    id: "volume",
    width: "100%",
    height: VOLUME_HEIGHT,
    bars: [],
  })
  chartCol.add(volume)

  const xAxis = new XAxis(renderer.root.ctx, {
    id: "xAxis",
    width: "100%",
    height: 1,
    bars: [],
    barInterval: barIntervalMs,
    tickCount: 5,
    locale: "en-GB",
  })
  chartCol.add(xAxis)

  const rightCol = new BoxRenderable(renderer.root.ctx, {
    id: "rightCol",
    flexDirection: "column",
    width: 30,
    height: "100%",
    marginLeft: 1,
  })
  contentRow.add(rightCol)

  const book = new OrderBook(renderer.root.ctx, {
    id: "orderBook",
    width: "100%",
    flexGrow: 1,
    pricePrecision: 2,
  })
  rightCol.add(book)

  const tradeTape = new TradeTape(renderer.root.ctx, {
    id: "tradeTape",
    width: "100%",
    height: TRADE_TAPE_HEIGHT,
    marginTop: 1,
    pricePrecision: 2,
    capacity: TRADE_TAPE_HEIGHT,
  })
  rightCol.add(tradeTape)

  const footerRow = new BoxRenderable(renderer.root.ctx, {
    id: "footerRow",
    flexDirection: "row",
    width: "100%",
    height: 1,
    marginTop: 1,
  })
  root.add(footerRow)

  const help = new TextRenderable(renderer.root.ctx, {
    id: "help",
    flexGrow: 1,
    height: 1,
    content: "",
  })
  footerRow.add(help)

  const sourcePanel = opts.sourceSummary === undefined ? null : new SourceDiagnosticsPanelRenderable(renderer.root.ctx, {
    id: "sourcePanel",
    width: opts.sourceSummaryWidth ?? 44,
    height: 1,
    summary: opts.sourceSummary,
  })
  if (sourcePanel !== null) footerRow.add(sourcePanel)

  const perfMonitor = new PerfMonitor({
    windowMs: 1000,
    ...(opts.perfMaxEvents !== undefined ? { maxEvents: opts.perfMaxEvents } : {}),
  })
  const perfHud = new PerfHud(renderer.root.ctx, {
    id: "perfHud",
    width: 20,
    height: 1,
    monitor: perfMonitor,
  })
  footerRow.add(perfHud)

  return {
    root,
    title,
    infoBar,
    yAxis,
    annotation,
    candlePane,
    candle,
    lineChart,
    livePriceLine,
    volume,
    xAxis,
    book,
    tradeTape,
    help,
    sourcePanel,
    perfMonitor,
    perfHud,
  }
}

export function applyDemoTheme(layout: DemoLayout, theme: ThemeBundle): void {
  layout.candle.setTheme(theme.candle)
  layout.lineChart.setTheme({ fg: theme.candle.bull, bg: theme.candle.bg })
  layout.volume.setTheme(theme.candle)
  layout.livePriceLine.setTheme(livePriceLineThemeFor(theme))

  const bookTheme: Partial<OrderBookTheme> = {
    bidFg: theme.depth.bidFg,
    askFg: theme.depth.askFg,
    bidPrice: theme.depth.bidFg,
    askPrice: theme.depth.askFg,
    size: theme.help,
    separator: theme.help,
    crossed: theme.candle.bear,
    bg: theme.depth.bg,
  }
  layout.book.setTheme(bookTheme)

  const tapeTheme: Partial<TradeTapeTheme> = {
    time: theme.help,
    buy: theme.candle.bull,
    sell: theme.candle.bear,
    neutral: theme.help,
    size: theme.help,
    bg: theme.candle.bg,
  }
  layout.tradeTape.setTheme(tapeTheme)

  const perfTheme: Partial<PerfHudTheme> = {
    label: theme.help,
    value: theme.candle.bull,
    warn: theme.candle.bear,
    bg: theme.candle.bg,
  }
  layout.perfHud.setTheme(perfTheme)
  layout.sourcePanel?.setTheme({
    label: theme.help,
    idle: theme.help,
    warming: theme.candle.doji,
    ok: theme.candle.bull,
    stale: theme.candle.doji,
    error: theme.candle.bear,
    stopped: theme.help,
    bg: theme.candle.bg,
  })

  layout.annotation.setTheme({
    bullish: { glyph: "▲", fg: theme.candle.bull, bg: theme.candle.bg },
    bearish: { glyph: "▼", fg: theme.candle.bear, bg: theme.candle.bg },
    neutral: { glyph: "◆", fg: theme.candle.doji, bg: theme.candle.bg },
    bg: theme.candle.bg,
  })
  layout.yAxis.setTheme({
    label: theme.help,
    axis: theme.candle.wick ?? theme.title,
    bg: theme.candle.bg,
  })
  layout.xAxis.setTheme({ label: theme.help, bg: theme.candle.bg })
  layout.infoBar.setTheme({
    symbol: theme.title,
    label: theme.help,
    value: theme.title,
    bull: theme.candle.bull,
    bear: theme.candle.bear,
    separator: theme.help,
    bg: theme.candle.bg,
  })
}

export function formatPatternTag(m: PatternMatch | null): string {
  if (m === null) return ""
  const arrow = m.bullish === true ? "▲" : m.bullish === false ? "▼" : "◆"
  return `${arrow} ${m.name} ${m.confidence.toFixed(2)}`
}
