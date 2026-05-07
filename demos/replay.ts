/**
 * Replay demo — feeds a JSONL tick fixture through the same renderables
 * the live `desk.ts` demo uses, at wall-clock pace by default.
 *
 *   bun run demos/replay.ts screenshots/tape-C0FFEE-2026-05-07T...jsonl
 *   bun run demos/replay.ts <path> --fast      # max-speed (no sleeping)
 *   bun run demos/replay.ts <path> --speed=4   # 4x wall-clock
 *
 * Layout mirrors desk.ts but without the synthetic-stream / record /
 * seed-cycle controls. The playback exists to validate that recordings
 * round-trip visually identically through the renderables — i.e. that
 * a session captured via `desk.ts`'s `c` hotkey reproduces the same
 * frame stream when replayed.
 *
 * Hotkeys:
 *   q              quit
 *   t              cycle theme
 *   b              toggle candle style (block ↔ box)
 *   p              pause / resume
 *   < / >          slower / faster (halves / doubles speed)
 *   f              cycle FPS warning threshold
 *   r              restart playback from the beginning
 *   s              save current frame as PNG into screenshots/
 */

import {
  createCliRenderer, BoxRenderable, TextRenderable, RGBA,
} from "@opentui/core"
import { writeFileSync, mkdirSync, existsSync, appendFileSync } from "node:fs"
import { basename, join } from "node:path"
import { FPS_WARN_PRESETS, cyclePresetIndex } from "./perf-controls.ts"
import {
  Candle, OrderBook, TradeTape, PatternAnnotated,
  YAxis, XAxis, InfoBar, VolumePane,
  PerfHud, PerfMonitor,
  captureFrame, renderFrameToPng,
  classify,
  syntheticBookEvolver,
  loadTicksJsonl,
  type SyntheticBookEvolver,
} from "../src/index.ts"
import type {
  Tick, CandleTheme, DepthTheme, CandleStyle,
  OrderBookTheme, TradeTapeTheme, PerfHudTheme,
  PatternMatch,
} from "../src/index.ts"

// ─── Error fallback (matches desk.ts) ──────────────────────────────────────
const ERR_LOG = process.env["TAPE_ERROR_LOG"] ?? "/tmp/opentui-tape-replay.err"
function logFatal(label: string, err: unknown): void {
  const ts = new Date().toISOString()
  const stack = err instanceof Error ? err.stack ?? err.message : String(err)
  try { appendFileSync(ERR_LOG, `\n[${ts}] ${label}\n${stack}\n`) } catch { /* */ }
  process.stderr.write(`\n${label}: see ${ERR_LOG}\n${stack}\n`)
}
process.on("uncaughtException", (err) => { logFatal("uncaughtException", err); process.exit(1) })
process.on("unhandledRejection", (err) => { logFatal("unhandledRejection", err); process.exit(1) })

// ─── CLI parse ─────────────────────────────────────────────────────────────

interface ReplayArgs {
  readonly path: string
  readonly fast: boolean
  readonly speed: number
}

function parseArgs(argv: ReadonlyArray<string>): ReplayArgs {
  const positional: string[] = []
  let fast = false
  let speed = 1
  for (const arg of argv.slice(2)) {
    if (arg === "--fast") { fast = true; continue }
    if (arg.startsWith("--speed=")) {
      const n = Number(arg.slice("--speed=".length))
      if (Number.isFinite(n) && n > 0) speed = n
      continue
    }
    if (arg.startsWith("-")) continue
    positional.push(arg)
  }
  if (positional.length === 0) {
    process.stderr.write(
      "usage: bun run demos/replay.ts <path.jsonl> [--fast | --speed=N]\n",
    )
    process.exit(2)
  }
  return { path: positional[0]!, fast, speed }
}

const args = parseArgs(process.argv)

if (!existsSync(args.path)) {
  process.stderr.write(`replay: file not found: ${args.path}\n`)
  process.exit(2)
}

// Eager load. Replay fixtures are typically <100 MB; streaming variants
// are a tape-store v1 concern.
const ticks: Tick[] = await loadTicksJsonl(args.path)
if (ticks.length === 0) {
  process.stderr.write(`replay: no ticks in ${args.path}\n`)
  process.exit(2)
}

// ─── Theme presets (subset of desk.ts) ─────────────────────────────────────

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

// ─── Mode flags (hoisted so refreshLabels won't TDZ) ───────────────────────

let themeIdx = 0
let paused = false
let candleStyle: CandleStyle = "block"
let speed = args.fast ? Infinity : args.speed
let cursor = 0 // index into ticks[]
let lastPattern: PatternMatch | null = null
let fpsWarnIdx = 1 // 30 FPS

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
  symbol: ticks[0]!.symbol,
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
const TRADE_TAPE_HEIGHT = 8
const BAR_INTERVAL_MS = 500

const yAxisCol = new BoxRenderable(renderer.root.ctx, {
  id: "yAxisCol", flexDirection: "column",
  width: Y_AXIS_WIDTH, height: "100%",
})
contentRow.add(yAxisCol)

const yAxisAnnoSpacer = new BoxRenderable(renderer.root.ctx, {
  id: "yAxisAnnoSpacer", width: "100%", height: 1,
})
yAxisCol.add(yAxisAnnoSpacer)

const yAxis = new YAxis(renderer.root.ctx, {
  id: "yAxis", width: "100%", flexGrow: 1,
  scale: { min: 99.5, max: 100.5 },
  tickSpacing: 4,
  precision: "auto",
  labelWidth: Y_AXIS_WIDTH - 1,
})
yAxisCol.add(yAxis)

const yAxisVolSpacer = new BoxRenderable(renderer.root.ctx, {
  id: "yAxisVolSpacer", width: "100%", height: VOLUME_HEIGHT,
})
yAxisCol.add(yAxisVolSpacer)

const yAxisXAxisSpacer = new BoxRenderable(renderer.root.ctx, {
  id: "yAxisXAxisSpacer", width: "100%", height: 1,
})
yAxisCol.add(yAxisXAxisSpacer)

const chartCol = new BoxRenderable(renderer.root.ctx, {
  id: "chartCol", flexDirection: "column", flexGrow: 1, height: "100%",
})
contentRow.add(chartCol)

const annotation = new PatternAnnotated(renderer.root.ctx, {
  id: "annotation", width: "100%", height: 1,
  bars: [], confidenceFloor: 0.50,
})
chartCol.add(annotation)

const candle = new Candle(renderer.root.ctx, {
  id: "candle", width: "100%", flexGrow: 1,
  barInterval: BAR_INTERVAL_MS,
})
chartCol.add(candle)

const volume = new VolumePane(renderer.root.ctx, {
  id: "volume", width: "100%", height: VOLUME_HEIGHT, bars: [],
})
chartCol.add(volume)

const xAxis = new XAxis(renderer.root.ctx, {
  id: "xAxis", width: "100%", height: 1,
  bars: [], barInterval: BAR_INTERVAL_MS,
  tickCount: 5, locale: "en-GB",
})
chartCol.add(xAxis)

const rightCol = new BoxRenderable(renderer.root.ctx, {
  id: "rightCol", flexDirection: "column",
  width: 30, height: "100%", marginLeft: 1,
})
contentRow.add(rightCol)

const book = new OrderBook(renderer.root.ctx, {
  id: "orderBook", width: "100%", flexGrow: 1, pricePrecision: 2,
})
rightCol.add(book)

const tradeTape = new TradeTape(renderer.root.ctx, {
  id: "tradeTape", width: "100%", height: TRADE_TAPE_HEIGHT,
  marginTop: 1, pricePrecision: 2, capacity: TRADE_TAPE_HEIGHT,
})
rightCol.add(tradeTape)

const footerRow = new BoxRenderable(renderer.root.ctx, {
  id: "footerRow", flexDirection: "row", width: "100%", height: 1, marginTop: 1,
})
root.add(footerRow)

const help = new TextRenderable(renderer.root.ctx, {
  id: "help", flexGrow: 1, height: 1, content: "",
})
footerRow.add(help)

// Replay can drive 8x and beyond; size for a few thousand events/window.
const perfMonitor = new PerfMonitor({ windowMs: 1000, maxEvents: 8_000 })
const perfHud = new PerfHud(renderer.root.ctx, {
  id: "perfHud", width: 20, height: 1,
  monitor: perfMonitor,
})
footerRow.add(perfHud)

// ─── Theme application ────────────────────────────────────────────────────

function applyTheme(): void {
  const t = THEMES[themeIdx]!
  candle.setTheme(t.candle)
  volume.setTheme(t.candle)
  const bookTheme: Partial<OrderBookTheme> = {
    bidFg: t.depth.bidFg, askFg: t.depth.askFg,
    bidPrice: t.depth.bidFg, askPrice: t.depth.askFg,
    size: t.help, separator: t.help, bg: t.depth.bg,
  }
  book.setTheme(bookTheme)
  const tapeTheme: Partial<TradeTapeTheme> = {
    time: t.help, buy: t.candle.bull, sell: t.candle.bear,
    neutral: t.help, size: t.help, bg: t.candle.bg,
  }
  tradeTape.setTheme(tapeTheme)
  const perfTheme: Partial<PerfHudTheme> = {
    label: t.help, value: t.candle.bull, warn: t.candle.bear, bg: t.candle.bg,
  }
  perfHud.setTheme(perfTheme)
  annotation.setTheme({
    bullish: { glyph: "▲", fg: t.candle.bull, bg: t.candle.bg },
    bearish: { glyph: "▼", fg: t.candle.bear, bg: t.candle.bg },
    neutral: { glyph: "◆", fg: t.candle.doji, bg: t.candle.bg },
    bg:      t.candle.bg,
  })
  yAxis.setTheme({ label: t.help, axis: t.candle.wick ?? t.title, bg: t.candle.bg })
  xAxis.setTheme({ label: t.help, bg: t.candle.bg })
  infoBar.setTheme({
    symbol: t.title, label: t.help, value: t.title,
    bull: t.candle.bull, bear: t.candle.bear,
    separator: t.help, bg: t.candle.bg,
  })
  refreshLabels()
}

function formatPattern(m: PatternMatch | null): string {
  if (m === null) return ""
  const arrow = m.bullish === true ? "▲" : m.bullish === false ? "▼" : "◆"
  return `${arrow} ${m.name} ${m.confidence.toFixed(2)}`
}

function refreshLabels(): void {
  const t = THEMES[themeIdx]!
  const styleBadge = candleStyle === "box" ? " · box" : ""
  const stateBadge = paused ? " · PAUSED" : ""
  const speedBadge = speed === Infinity ? " · MAX" : ` · ${speed}x`
  const fpsWarn = FPS_WARN_PRESETS[fpsWarnIdx]!
  const patternTag = lastPattern ? ` · ${formatPattern(lastPattern)}` : ""
  const progress = `${cursor}/${ticks.length}`
  const fileTag = basename(args.path)
  title.content =
    `tape · REPLAY · ${fileTag} · ${progress}${styleBadge}${speedBadge} · warn=${fpsWarn} FPS${stateBadge}${patternTag}`
  if (lastPattern && lastPattern.bullish === true) title.fg = t.candle.bull
  else if (lastPattern && lastPattern.bullish === false) title.fg = t.candle.bear
  else title.fg = t.title
  help.content = "q quit · t theme · b box · p pause · < > speed · f fps · r restart · s save"
  help.fg = t.help
}

applyTheme()

// ─── Synthetic book derived from playback ──────────────────────────────────
//
// Recorded fixtures only carry tick data; OrderBook still needs an asks/
// bids stream. Drive a deterministic syntheticBookEvolver off the first
// tick's hash so the book replay is also reproducible across runs.

let bookEvolver: SyntheticBookEvolver = syntheticBookEvolver({
  seed: hashTickSeed(ticks[0]!),
})

function hashTickSeed(tick: Tick): number {
  // Cheap hash: combine ts and price digits into a 32-bit seed. Stable
  // for any given fixture (same tick → same seed → same book replay).
  let h = tick.ts | 0
  h = (h * 31 + Math.floor(tick.price * 1000)) | 0
  return h === 0 ? 0xCAFE : h
}

// ─── Lifecycle ─────────────────────────────────────────────────────────────

let alive = true
let lastTradePrice: number | null = null
let currentBar = bucketOf(ticks[0]!.ts)

function bucketOf(ts: number): number {
  return Math.floor(ts / BAR_INTERVAL_MS) * BAR_INTERVAL_MS
}

function shutdown(exitCode: number): void {
  if (!alive) return
  alive = false
  try { renderer.destroy() } catch { /* */ }
  process.exit(exitCode)
}
process.on("SIGINT",  () => shutdown(0))
process.on("SIGTERM", () => shutdown(0))

function applyTick(tick: Tick): void {
  if (!alive) return
  const bucket = bucketOf(tick.ts)
  if (bucket > currentBar) {
    currentBar = bucket
    const bars = candle.getBars()
    const finalized = bars.slice(0, -1)
    if (finalized.length >= 1) {
      const matches = classify(finalized)
      lastPattern = matches.length > 0 ? matches[0]! : null
      refreshLabels()
    }
    annotation.setBars(finalized)
  }
  candle.onTick(tick)
  const liveScale = candle.getScale()
  if (liveScale !== null) yAxis.setScale(liveScale)
  const liveBars = candle.getBars()
  infoBar.setBars(liveBars)
  xAxis.setBars(liveBars)
  volume.setBars(liveBars)
  book.setBook(bookEvolver.next(tick.price))

  const recordedSide = tick.side
  const inferredSide: Tick["side"] | undefined =
    recordedSide ?? (
      lastTradePrice === null ? undefined
      : tick.price > lastTradePrice ? "ask"
      : tick.price < lastTradePrice ? "bid"
      : "trade"
    )
  tradeTape.push(inferredSide === undefined ? tick : { ...tick, side: inferredSide })
  lastTradePrice = tick.price
  perfMonitor.recordTick()
  perfHud.poke()
}

// ─── Playback driver ───────────────────────────────────────────────────────
//
// Async loop: walks `ticks[cursor..]`, applies each tick, then waits the
// inter-tick wall-clock delta divided by `speed`. `Infinity` speed means
// no waiting (`--fast`). Pause is implemented as a polled flag — every
// 50 ms the loop checks `paused` and resumes when it flips.

const MAX_INTER_TICK_WAIT_MS = 1000

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

async function playbackLoop(): Promise<void> {
  while (alive && cursor < ticks.length) {
    while (paused && alive) await sleep(50)
    if (!alive) return

    const tick = ticks[cursor]!
    const prev = cursor > 0 ? ticks[cursor - 1]! : tick
    applyTick(tick)
    cursor++
    refreshLabels()

    if (cursor >= ticks.length) break
    if (speed === Infinity) continue

    const dt = (ticks[cursor]!.ts - prev.ts) / speed
    if (dt > 0) await sleep(Math.min(dt, MAX_INTER_TICK_WAIT_MS))
  }
  if (alive) {
    flashTitle("playback complete (press r to restart)", THEMES[themeIdx]!.candle.bull, 3000)
  }
}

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

function restartPlayback(): void {
  cursor = 0
  lastTradePrice = null
  lastPattern = null
  candle.setBars([])
  volume.setBars([])
  annotation.setBars([])
  infoBar.setBars([])
  xAxis.setBars([])
  yAxis.setScale({ min: 99.5, max: 100.5 })
  tradeTape.clear()
  book.setBook({ asks: [], bids: [] })
  bookEvolver = syntheticBookEvolver({ seed: hashTickSeed(ticks[0]!) })
  currentBar = bucketOf(ticks[0]!.ts)
  refreshLabels()
}

void playbackLoop().catch((err) => logFatal("playbackLoop", err))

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
    case "r":
      restartPlayback()
      // Loop drives itself if cursor was at end; otherwise it's already
      // running and will pick up the new cursor next iteration.
      if (cursor === 0 && !alive === false) {
        void playbackLoop().catch((err) => logFatal("restart playbackLoop", err))
      }
      return
    case "s":
      saveScreenshot()
      return
  }
  if (event.sequence === ">" || event.sequence === ".") {
    speed = speed === Infinity ? Infinity : speed * 2
    refreshLabels()
  } else if (event.sequence === "<" || event.sequence === ",") {
    speed = speed === Infinity ? 8 : Math.max(0.125, speed / 2)
    refreshLabels()
  }
})

function saveScreenshot(): void {
  const frame = captureFrame(renderer.currentRenderBuffer)
  const png = renderFrameToPng(frame, { cellWidth: 8, cellHeight: 16 })
  const dir = process.env["TAPE_SCREENSHOT_DIR"] ?? "screenshots"
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  const ts = new Date().toISOString().replace(/[:.]/g, "-")
  const path = join(dir, `replay-${basename(args.path, ".jsonl")}-${ts}.png`)
  writeFileSync(path, png)
  flashTitle(`saved → ${path}`, THEMES[themeIdx]!.candle.bull)
}
