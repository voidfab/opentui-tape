/**
 * Smoke demo for opentui-tape.
 *
 * Layout (flexbox via @opentui/core):
 *
 *   ┌──────────────── title bar ─────────────────────────────────────┐
 *   │ tape · DEMO · <theme> · <interval>ms bars · <state>             │
 *   ├──────────────── info bar ──────────────────────────────────────┤
 *   │ DEMO  Last 100.05 ↑ +0.05 (+0.05%)  H 100.50  L 99.80  V 1.2K   │
 *   ├──────┬─────────────────────────────────┬───────────────────────┤
 *   │ y    │ pattern annotation row          │ order book            │
 *   │ axis │ candle chart (flex-grow)        │   asks / spread / bids│
 *   │ (9w) │                                 │   (flex-grow)         │
 *   │      ├─────────────────────────────────┼───────────────────────┤
 *   │      │ volume column chart             │ trade tape            │
 *   │      ├─────────────────────────────────┤   newest at top       │
 *   │      │ x-axis time labels (HH:MM)      │   8 rows × 30 wide    │
 *   ├──────┴─────────────────────────────────┴───────────────────────┤
 *   │ q quit · t theme · b box · i interval · r reset · p pause · s  │
 *   └────────────────────────────────────────────────────────────────┘
 *
 * Hotkeys:
 *   q              quit
 *   t              cycle theme (default → bloomberg → phosphor)
 *   b              toggle candle style (block ↔ box)
 *   n              cycle PRNG seed → next deterministic stream
 *   i              cycle bar interval (250 / 500 / 1000 ms)
 *   [ / ]          lower / raise target TPS
 *   f              cycle FPS warning threshold
 *   r              reset panels and replay the current seed
 *   c              toggle tape-store recording → screenshots/tape-{seed}-{ts}.jsonl
 *   + / -          adjust order book maxSize (auto by default)
 *   p              pause / resume the synthetic tick stream
 *   s              save current frame as PNG into screenshots/
 */

import {
  createCliRenderer, BoxRenderable, TextRenderable, RGBA,
} from "@opentui/core"
import { writeFileSync, appendFileSync, mkdirSync, existsSync } from "node:fs"
import { join } from "node:path"
import {
  FPS_WARN_PRESETS,
  LIVE_TICK_INTERVAL_PRESETS_MS,
  cyclePresetIndex,
  formatTargetTps,
  stepPresetIndex,
} from "./perf-controls.ts"

// ─── Error fallback ────────────────────────────────────────────────────────
//
// OpenTUI puts the terminal into raw + mouse-capture mode. When an exception
// fires (init TDZ, async tick handler, etc.) the framework draws an error
// UI but the mouse-capture mode blocks system text selection — the error is
// visible but un-copyable.
//
// Mirror every uncaught error to a stable file path so the user has a copy-
// pastable artefact regardless of what the on-screen UI is doing. The file
// is appended (one per invocation), then the process exits with a non-zero
// code so the shell sees the failure cleanly.
const ERR_LOG = process.env["TAPE_ERROR_LOG"] ?? "/tmp/opentui-tape-demo.err"

function logFatal(label: string, err: unknown): void {
  const ts = new Date().toISOString()
  const stack = err instanceof Error ? err.stack ?? err.message : String(err)
  try {
    appendFileSync(ERR_LOG, `\n[${ts}] ${label}\n${stack}\n`)
  } catch { /* if even appendFileSync fails, fall through to stderr */ }
  // Also surface on stderr so it's visible after the renderer tears down.
  process.stderr.write(`\n${label}: see ${ERR_LOG}\n${stack}\n`)
}

process.on("uncaughtException", (err) => { logFatal("uncaughtException", err); process.exit(1) })
process.on("unhandledRejection", (err) => { logFatal("unhandledRejection", err); process.exit(1) })
import {
  Candle, OrderBook, TradeTape, PatternAnnotated,
  YAxis, XAxis, InfoBar, VolumePane,
  PerfHud, PerfMonitor,
  captureFrame, renderFrameToPng,
  classify,
  syntheticTicks, syntheticBookEvolver,
  TapeStore,
  type SyntheticBookEvolver,
} from "../src/index.ts"
import type {
  Tick, CandleTheme, DepthTheme, CandleStyle,
  OrderBookTheme, TradeTapeTheme, PerfHudTheme,
  PatternMatch,
} from "../src/index.ts"

// ─── Theme presets ─────────────────────────────────────────────────────────

interface ThemeBundle {
  readonly name: string
  readonly candle: CandleTheme
  readonly depth:  DepthTheme
  readonly title:  RGBA
  readonly help:   RGBA
}

const THEMES: ReadonlyArray<ThemeBundle> = [
  {
    name: "default",
    candle: {
      bull: RGBA.fromValues(0.40, 0.85, 0.55, 1),
      bear: RGBA.fromValues(0.95, 0.35, 0.40, 1),
      doji: RGBA.fromValues(0.65, 0.65, 0.65, 1),
      bg:   RGBA.fromValues(0,    0,    0,    1),
      wick: RGBA.fromValues(0.75, 0.75, 0.75, 1),
    },
    depth: {
      bidFg: RGBA.fromValues(0.40, 0.85, 0.55, 1),
      askFg: RGBA.fromValues(0.95, 0.35, 0.40, 1),
      bg:    RGBA.fromValues(0,    0,    0,    1),
    },
    title: RGBA.fromValues(0.85, 0.85, 0.85, 1),
    help:  RGBA.fromValues(0.55, 0.55, 0.55, 1),
  },
  {
    name: "bloomberg",
    candle: {
      bull: RGBA.fromValues(1.00, 0.55, 0.10, 1),
      bear: RGBA.fromValues(0.55, 0.55, 0.55, 1),
      doji: RGBA.fromValues(0.40, 0.40, 0.40, 1),
      bg:   RGBA.fromValues(0,    0,    0,    1),
      wick: RGBA.fromValues(0.85, 0.85, 0.85, 1),
    },
    depth: {
      bidFg: RGBA.fromValues(1.00, 0.55, 0.10, 1),
      askFg: RGBA.fromValues(0.55, 0.55, 0.55, 1),
      bg:    RGBA.fromValues(0,    0,    0,    1),
    },
    title: RGBA.fromValues(1.00, 0.55, 0.10, 1),
    help:  RGBA.fromValues(0.65, 0.45, 0.20, 1),
  },
  {
    name: "phosphor",
    candle: {
      bull: RGBA.fromValues(0.30, 0.95, 0.60, 1),
      bear: RGBA.fromValues(0.10, 0.45, 0.30, 1),
      doji: RGBA.fromValues(0.20, 0.65, 0.40, 1),
      bg:   RGBA.fromValues(0,    0.04, 0.02, 1),
      wick: RGBA.fromValues(0.50, 0.95, 0.65, 1),
    },
    depth: {
      bidFg: RGBA.fromValues(0.30, 0.95, 0.60, 1),
      askFg: RGBA.fromValues(0.10, 0.55, 0.35, 1),
      bg:    RGBA.fromValues(0,    0.04, 0.02, 1),
    },
    title: RGBA.fromValues(0.50, 0.95, 0.65, 1),
    help:  RGBA.fromValues(0.30, 0.65, 0.40, 1),
  },
]

const INTERVALS_MS = [250, 500, 1000] as const

// ─── Renderer + layout ─────────────────────────────────────────────────────

const renderer = await createCliRenderer({ exitOnCtrlC: true })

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
  symbol: "DEMO",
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

const Y_AXIS_WIDTH = 9
const VOLUME_HEIGHT = 4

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

const candle = new Candle(renderer.root.ctx, {
  id: "candle",
  width: "100%",
  flexGrow: 1,
  barInterval: INTERVALS_MS[1],
})
chartCol.add(candle)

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
  barInterval: INTERVALS_MS[1],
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

const TRADE_TAPE_HEIGHT = 8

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

// PerfMonitor sized for a typical 1 kHz tick stream over a 1 s window
// (1 000 ticks + ≤ 100 frames ≪ default 4 096 cap).
const perfMonitor = new PerfMonitor({ windowMs: 1000 })
const perfHud = new PerfHud(renderer.root.ctx, {
  id: "perfHud",
  width: 20,
  height: 1,
  monitor: perfMonitor,
})
footerRow.add(perfHud)

// ─── Live state ────────────────────────────────────────────────────────────

const SEED_TABLE = [0xC0FFEE, 0xBADF00D, 0xDECAFBAD, 0xFACEFEED, 0x1337CAFE] as const

let themeIdx = 0
let intervalIdx = 1
let seedIdx = 0
let depthMaxOverride: number | null = null
let paused = false
let candleStyle: CandleStyle = "block"
let lastPattern: PatternMatch | null = null
let tickIntervalIdx = 2 // 50 ms = 20 target TPS
let fpsWarnIdx = 1 // 30 FPS

// Recording state. Hoisted alongside the mode flags so refreshLabels
// (called from applyTheme during init) can dereference them without a
// TDZ — the lifecycle TDZ trap that bit us on the seed-table hoist in
// CP18 still applies whenever new state participates in label rendering.
let recorder: TapeStore | null = null
let recorderPath: string | null = null

function applyTheme(): void {
  const t = THEMES[themeIdx]!
  candle.setTheme(t.candle)
  // VolumePane mirrors the candle palette so each volume bar uses the
  // same bull/bear/doji colour as its corresponding candle.
  volume.setTheme(t.candle)
  // OrderBook accepts a partial theme; the underlying DepthTheme fields
  // map directly, and the price-label colours track the bid/ask hue so
  // the labels read as the matching side.
  const bookTheme: Partial<OrderBookTheme> = {
    bidFg:    t.depth.bidFg,
    askFg:    t.depth.askFg,
    bidPrice: t.depth.bidFg,
    askPrice: t.depth.askFg,
    size:     t.help,
    separator:t.help,
    bg:       t.depth.bg,
  }
  book.setTheme(bookTheme)
  // TradeTape buy/sell colours mirror the candle palette so an upward
  // print reads as the same colour as a green candle.
  const tapeTheme: Partial<TradeTapeTheme> = {
    time:    t.help,
    buy:     t.candle.bull,
    sell:    t.candle.bear,
    neutral: t.help,
    size:    t.help,
    bg:      t.candle.bg,
  }
  tradeTape.setTheme(tapeTheme)
  // PerfHud reads as faded chrome (label = help fade) with the candle's
  // bull as the value tint so high-rate streams pop.
  const perfTheme: Partial<PerfHudTheme> = {
    label: t.help,
    value: t.candle.bull,
    warn:  t.candle.bear,
    bg:    t.candle.bg,
  }
  perfHud.setTheme(perfTheme)
  // Sync the marker colours to the candle's bull/bear/doji palette so
  // the marker row reads consistently with the chart it sits above.
  annotation.setTheme({
    bullish: { glyph: "▲", fg: t.candle.bull, bg: t.candle.bg },
    bearish: { glyph: "▼", fg: t.candle.bear, bg: t.candle.bg },
    neutral: { glyph: "◆", fg: t.candle.doji, bg: t.candle.bg },
    bg:      t.candle.bg,
  })
  // The y-axis label colour follows the help/title fade so labels feel
  // like chrome rather than fighting the chart for attention.
  yAxis.setTheme({
    label: t.help,
    axis:  t.candle.wick ?? t.title,
    bg:    t.candle.bg,
  })
  // X-axis follows the same chrome fade.
  xAxis.setTheme({
    label: t.help,
    bg:    t.candle.bg,
  })
  // The info bar's bull/bear use the candle palette so an up-tick is
  // immediately recognisable as the same colour as a green candle.
  infoBar.setTheme({
    symbol:    t.title,
    label:     t.help,
    value:     t.title,
    bull:      t.candle.bull,
    bear:      t.candle.bear,
    separator: t.help,
    bg:        t.candle.bg,
  })
  refreshLabels()
}

/**
 * Format the top pattern match for display. Returns a short tag like
 * "▲ bullish-engulfing 0.78" or empty string when no pattern matched
 * above the per-pattern floor on the latest finalized bar.
 *
 * The arrow uses ▲ for bullish, ▼ for bearish, ◆ for neutral (doji
 * family) so the bias is visible at a glance even before reading the
 * pattern name.
 */
function formatPattern(m: PatternMatch | null): string {
  if (m === null) return ""
  const arrow = m.bullish === true ? "▲" : m.bullish === false ? "▼" : "◆"
  return `${arrow} ${m.name} ${m.confidence.toFixed(2)}`
}

function refreshLabels(): void {
  const t = THEMES[themeIdx]!
  const interval = INTERVALS_MS[intervalIdx]!
  const maxLabel = depthMaxOverride === null ? "auto" : depthMaxOverride.toString()
  const styleBadge = candleStyle === "box" ? " · box" : ""
  const stateBadge = paused ? " · PAUSED" : ""
  const recBadge = recorder !== null ? " · ● REC" : ""
  const patternTag = lastPattern ? ` · ${formatPattern(lastPattern)}` : ""
  const seedTag = ` · seed=0x${SEED_TABLE[seedIdx]!.toString(16).toUpperCase()}`
  const targetTps = formatTargetTps(LIVE_TICK_INTERVAL_PRESETS_MS[tickIntervalIdx]!)
  const fpsWarn = FPS_WARN_PRESETS[fpsWarnIdx]!
  title.content = `tape · DEMO · ${t.name}${styleBadge}${seedTag} · ${interval}ms bars · target=${targetTps} TPS · warn=${fpsWarn} FPS · maxSize=${maxLabel}${stateBadge}${recBadge}${patternTag}`
  // Tint the title to match the latest pattern's bias (bull / bear /
  // neutral). Themes' `title` colour is the fallback when no pattern
  // is active.
  if (lastPattern && lastPattern.bullish === true) {
    title.fg = t.candle.bull
  } else if (lastPattern && lastPattern.bullish === false) {
    title.fg = t.candle.bear
  } else {
    title.fg = t.title
  }
  help.content = "q quit · t theme · b box · n seed · i interval · [] tps · f fps · r reset · c rec · +/- maxSize · p pause · s save"
  help.fg = t.help
}

applyTheme()

// ─── Synthetic stream (seeded — deterministic given a seed) ────────────────

let t = Date.now()
let currentBar = bucketOf(t)
let lastTradePrice: number | null = null

let tickStream: Iterator<Tick>
let bookEvolver: SyntheticBookEvolver

function rebuildStream(): void {
  const seed = SEED_TABLE[seedIdx]!
  tickStream = syntheticTicks({
    seed,
    symbol: "DEMO",
    startTs: t,
    tickIntervalMs: LIVE_TICK_INTERVAL_PRESETS_MS[tickIntervalIdx]!,
    startPrice: lastTradePrice ?? 100,
    volatility: 0.06,
    minSize: 1,
    maxSize: 10,
  })[Symbol.iterator]()
  bookEvolver = syntheticBookEvolver({ seed })
}
rebuildStream()

function bucketOf(ts: number): number {
  return Math.floor(ts / INTERVALS_MS[intervalIdx]!) * INTERVALS_MS[intervalIdx]!
}

function nextTick(): Tick {
  const next = tickStream.next()
  // Generator is infinite; `done` only fires if rebuildStream replaced
  // the iterator mid-frame (e.g. via the `n` hotkey). Recurse once with
  // the fresh stream so the tick timer never observes a missing tick.
  if (next.done) {
    return tickStream.next().value as Tick
  }
  return next.value
}

// Lifecycle flag: gates renderable mutations once teardown begins so a
// late-firing tick (or signal handler running between renderer.destroy
// and process.exit) doesn't write to a destroyed TextBuffer. This is the
// fix for the long-standing TextBuffer-destroyed teardown race carried
// in the cleanup punch list since CP15.
let alive = true
let tickTimer: ReturnType<typeof setInterval> | undefined
let lastTickTs = t

function shutdown(exitCode: number): void {
  if (!alive) return
  alive = false
  if (tickTimer !== undefined) clearInterval(tickTimer)
  // Best-effort: close any active recorder so its buffer hits disk.
  // Awaiting blocks the event loop briefly but the buffered window is
  // small (≤ flushThreshold) so this is sub-millisecond in practice.
  if (recorder !== null) {
    const r = recorder
    recorder = null
    r.close().catch((err) => logFatal("recorder.close on shutdown", err))
  }
  try { renderer.destroy() } catch { /* destroy is idempotent in spirit */ }
  process.exit(exitCode)
}

/**
 * Toggle tape-store recording. First call opens a fresh file at
 * `screenshots/tape-{seedHex}-{ISO}.jsonl`; second call closes it
 * (which flushes the in-memory buffer to disk). The flash on the
 * title bar is intentional — recording is a side-effecting operation
 * and the user should see acknowledgement immediately.
 */
async function toggleRecording(): Promise<void> {
  if (recorder === null) {
    const dir = process.env["TAPE_SCREENSHOT_DIR"] ?? "screenshots"
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
    const seedHex = SEED_TABLE[seedIdx]!.toString(16).toUpperCase()
    const stamp = new Date().toISOString().replace(/[:.]/g, "-")
    recorderPath = join(dir, `tape-${seedHex}-${stamp}.jsonl`)
    try {
      recorder = await TapeStore.open(recorderPath, {
        flushIntervalMs: 250,
        flushThreshold: 200,
      })
      flashTitle(`recording → ${recorderPath}`, THEMES[themeIdx]!.candle.bull)
    } catch (err) {
      logFatal("toggleRecording.open", err)
      recorder = null
      recorderPath = null
    }
  } else {
    const r = recorder
    const path = recorderPath
    recorder = null
    recorderPath = null
    try {
      // Capture count BEFORE close — count() includes buffered ticks
      // that close() will flush, so the returned number is exactly
      // what ends up on disk.
      const count = await r.count()
      await r.close()
      flashTitle(`recorded ${count} ticks → ${path}`, THEMES[themeIdx]!.candle.bull)
    } catch (err) {
      logFatal("toggleRecording.close", err)
    }
  }
  refreshLabels()
}

process.on("SIGINT",  () => shutdown(0))
process.on("SIGTERM", () => shutdown(0))

function restartTickTimer(): void {
  if (tickTimer !== undefined) clearInterval(tickTimer)
  tickTimer = setInterval(runTick, LIVE_TICK_INTERVAL_PRESETS_MS[tickIntervalIdx]!)
}

function retimeTickStream(): void {
  t = lastTickTs
  rebuildStream()
}

function runTick(): void {
  if (!alive || paused) return
  const tick = nextTick()
  lastTickTs = tick.ts
  const bucket = bucketOf(tick.ts)

  if (bucket > currentBar) {
    currentBar = bucket
    // A bar just rolled — the previous bar is finalized. Classify the
    // tail of the bar series so the title bar reflects whatever pattern
    // (if any) just printed. Single-bar matches dominate when there's
    // no multi-bar match; the top result is the most-confident one
    // because `classify` sorts descending.
    const bars = candle.getBars()
    // The bar that JUST rolled is now the second-to-last (the new one is
    // a freshly-opened bar with O==H==L==C). Slice to exclude it so the
    // classifier sees the finalized bar at the tail.
    const finalized = bars.slice(0, -1)
    if (finalized.length >= 1) {
      const matches = classify(finalized)
      lastPattern = matches.length > 0 ? matches[0]! : null
      refreshLabels()
    }
    // The PatternAnnotated overlay shows per-bar bias markers; feed it
    // the same finalized series so its column-aligned glyphs sit above
    // the candle's bars.
    annotation.setBars(finalized)
  }
  candle.onTick(tick)
  // Keep the y-axis labels honest with whatever scale the candle is
  // rendering this frame. Without this the axis numbers drift away
  // from the bars as a new local high or low arrives.
  const liveScale = candle.getScale()
  if (liveScale !== null) yAxis.setScale(liveScale)
  // Refresh the info bar, x-axis, and volume pane from the live bar
  // series. All three are derived views of the same series; sharing
  // here keeps them frame-coherent.
  const liveBars = candle.getBars()
  infoBar.setBars(liveBars)
  xAxis.setBars(liveBars)
  volume.setBars(liveBars)
  book.setBook(bookEvolver.next(tick.price))
  // TradeTape side inference: ticks above the previous print are
  // buyer-initiated (took the ask), ticks below are seller-initiated
  // (took the bid), unchanged are neutral. The synthetic generator
  // doesn't emit `side`, so the demo derives it here. Real feeds
  // should pass through `tick.side` directly.
  const inferredSide: Tick["side"] | undefined =
    lastTradePrice === null ? undefined
    : tick.price > lastTradePrice ? "ask"
    : tick.price < lastTradePrice ? "bid"
    : "trade"
  const enrichedTick: Tick = inferredSide === undefined ? tick : { ...tick, side: inferredSide }
  tradeTape.push(enrichedTick)
  lastTradePrice = tick.price
  // Recording: write to TapeStore if active. Errors are non-fatal —
  // we don't want a transient I/O blip to kill the demo, but they do
  // get mirrored to the error log for inspection.
  if (recorder !== null) {
    try { recorder.write(enrichedTick) } catch (err) { logFatal("recorder.write", err) }
  }
  // Track input rate (TPS). PerfHud self-records frames inside its
  // own renderSelf, so FPS is auto-tracked. The poke nudges the HUD
  // to re-render so its displayed numbers stay live as the tick
  // stream advances — without it, the HUD only updates when something
  // else asks the renderer to paint.
  perfMonitor.recordTick()
  perfHud.poke()
}

restartTickTimer()

// ─── Save current frame as PNG ─────────────────────────────────────────────

function saveScreenshot(): void {
  const frame = captureFrame(renderer.currentRenderBuffer)
  const png = renderFrameToPng(frame, { cellWidth: 8, cellHeight: 16 })

  const dir = process.env["TAPE_SCREENSHOT_DIR"] ?? "screenshots"
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })

  const ts = new Date().toISOString().replace(/[:.]/g, "-")
  const themeName = THEMES[themeIdx]!.name
  const filename = `tape-${themeName}-${ts}.png`
  const path = join(dir, filename)
  writeFileSync(path, png)

  flashTitle(`saved → ${path}`, THEMES[themeIdx]!.candle.bull)
}

/**
 * Briefly replace the title bar with a one-off message, then refresh
 * back to the live status string. Used by save / record toggles to
 * confirm a side-effecting action without taking over a row.
 */
function flashTitle(message: string, color: RGBA, durationMs = 1500): void {
  const originalFg = title.fg
  title.content = message
  title.fg = color
  setTimeout(() => {
    if (!alive) return
    title.fg = originalFg
    refreshLabels()
  }, durationMs)
}

function resetPanels(): void {
  candle.setBars([])
  volume.setBars([])
  annotation.setBars([])
  infoBar.setBars([])
  xAxis.setBars([])
  yAxis.setScale({ min: 99.5, max: 100.5 })
  depthMaxOverride = null
  book.setMaxSize(null)
  book.setBook({ asks: [], bids: [] })
  tradeTape.clear()
  lastTradePrice = null
  lastTickTs = t
  lastPattern = null
}

// ─── Hotkeys ───────────────────────────────────────────────────────────────

renderer.keyInput.on("keypress", (event) => {
  switch (event.name) {
    case "q":
      shutdown(0)
      return

    case "t":
      themeIdx = (themeIdx + 1) % THEMES.length
      applyTheme()
      return

    case "i":
      intervalIdx = (intervalIdx + 1) % INTERVALS_MS.length
      candle.setBarInterval(INTERVALS_MS[intervalIdx]!)
      xAxis.setBarInterval(INTERVALS_MS[intervalIdx]!)
      currentBar = bucketOf(t)
      refreshLabels()
      return

    case "r":
      resetPanels()
      // Re-seed both streams from the same seed so reset re-traces
      // exactly the previous walk. Cycle to the next seed via `n`.
      rebuildStream()
      refreshLabels()
      return

    case "n":
      seedIdx = (seedIdx + 1) % SEED_TABLE.length
      rebuildStream()
      resetPanels()
      refreshLabels()
      return

    case "b":
      candleStyle = candleStyle === "block" ? "box" : "block"
      candle.setStyle(candleStyle)
      refreshLabels()
      return

    case "p":
      paused = !paused
      refreshLabels()
      return

    case "f":
      fpsWarnIdx = cyclePresetIndex(FPS_WARN_PRESETS.length, fpsWarnIdx)
      perfHud.setWarnFps(FPS_WARN_PRESETS[fpsWarnIdx]!)
      refreshLabels()
      return

    case "c":
      void toggleRecording()
      return

    case "s":
      saveScreenshot()
      return
  }

  if (event.sequence === "+" || event.sequence === "=") {
    depthMaxOverride = (depthMaxOverride ?? 50) + 5
    book.setMaxSize(depthMaxOverride)
    refreshLabels()
  } else if (event.sequence === "-" || event.sequence === "_") {
    depthMaxOverride = Math.max(5, (depthMaxOverride ?? 50) - 5)
    book.setMaxSize(depthMaxOverride)
    refreshLabels()
  } else if (event.sequence === "]" || event.sequence === "}") {
    tickIntervalIdx = stepPresetIndex(LIVE_TICK_INTERVAL_PRESETS_MS.length, tickIntervalIdx, 1)
    retimeTickStream()
    restartTickTimer()
    refreshLabels()
  } else if (event.sequence === "[" || event.sequence === "{") {
    tickIntervalIdx = stepPresetIndex(LIVE_TICK_INTERVAL_PRESETS_MS.length, tickIntervalIdx, -1)
    retimeTickStream()
    restartTickTimer()
    refreshLabels()
  }
})
