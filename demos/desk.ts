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
 *   │ q quit · t theme · m mode · i interval · r reset · p pause · s │
 *   └────────────────────────────────────────────────────────────────┘
 *
 * Hotkeys:
 *   q              quit
 *   t              cycle theme (default → bloomberg → phosphor)
 *   m              cycle chart mode (candles / box / OHLC / HA / line / range)
 *   n              cycle PRNG seed → next deterministic stream
 *   i              cycle bar interval (250 / 500 / 1000 ms)
 *   [ / ]          lower / raise target TPS
 *   f              cycle FPS warning threshold
 *   d              toggle depth mode (per-level ↔ cumulative)
 *   g              cycle depth price grouping (raw / 0.01 / 0.1 / 1)
 *   r              reset panels and replay the current seed
 *   c              toggle recording → screenshots/tape-{seed}-{ts}/
 *   + / -          adjust order book maxSize (auto by default)
 *   p              pause / resume the synthetic tick stream
 *   s              save current frame as PNG into screenshots/
 */

import {
  createCliRenderer, type RGBA,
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
import {
  DESK_THEMES,
  createDemoLayout,
  applyDemoTheme,
  formatPatternTag,
} from "./demo-layout.ts"
import {
  DEPTH_PRICE_GROUPS,
  DEPTH_VIEW_MODES,
  formatDepthPriceGroup,
  formatDepthViewMode,
} from "./depth-controls.ts"
import {
  recordingPathsForSessionDir,
  recordingReviewMetadataFromEnv,
  writeRecordingManifest,
} from "./replay-files.ts"
import {
  DEMO_CHART_MODES,
  DEMO_RANGE_SIZES,
  candleStyleForDemoChartMode,
  formatDemoChartMode,
  formatRebuildWindow,
  isLineDemoChartMode,
  parseRebuildTickLimit,
  rebuildDemoTimeframe,
} from "./timeframe-controls.ts"
import {
  formatDemoSourceArgs,
  parseDemoSourceArgs,
} from "./source-controls.ts"
import {
  startSourceLive,
  type DemoSourceLiveSession,
} from "./source-adapter.ts"
import {
  createDeribitDemoSource,
  runDeribitPreflight,
  type DeribitPreflightResult,
} from "./source-deribit.ts"
import {
  formatSourceDiagnostics,
  initialSourceDiagnostics,
  sourceDiagnosticsWithError,
  sourceDiagnosticsWithEvent,
  sourceDiagnosticsWithPhase,
  sourceDiagnosticsWithSample,
  summarizeSourceDiagnostics,
  type DemoSourceDiagnostics,
} from "./source-diagnostics.ts"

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
  captureFrame, renderFrameToPng,
  classify,
  syntheticTicks, syntheticBookEvolver,
  TapeStore,
  appendBookSnapshotsJsonl,
  type SyntheticBookEvolver,
} from "../src/index.ts"
import type {
  Tick, OHLC, PatternMatch, OrderBookSnapshot,
} from "../src/index.ts"

const INTERVALS_MS = [250, 500, 1000] as const
const REBUILD_TICK_LIMIT = parseRebuildTickLimit(process.env["TAPE_REBUILD_TICKS"], 20_000)
const sourceArgs = parseDemoSourceArgs(process.argv.slice(2))
if (sourceArgs.source === "replay") {
  throw new Error("desk --source=replay is not wired yet; use `bun run d:replay` for packaged recordings")
}
const deribitPreflight = sourceArgs.source === "deribit"
  ? await runDeribitPreflight({ args: sourceArgs })
  : null
const initialSourceDiagnosticsState = initialDeskSourceDiagnostics(deribitPreflight)

// ─── Renderer + layout ─────────────────────────────────────────────────────

const renderer = await createCliRenderer({ exitOnCtrlC: true })

const layout = createDemoLayout(renderer, {
  symbol: sourceArgs.source === "synthetic" ? "DEMO" : sourceArgs.instrumentId,
  barIntervalMs: INTERVALS_MS[1],
  ...(sourceArgs.source === "deribit"
    ? { sourceSummary: summarizeSourceDiagnostics(initialSourceDiagnosticsState), sourceSummaryWidth: 42 }
    : {}),
})
const {
  title,
  infoBar,
  yAxis,
  annotation,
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
} = layout

// ─── Live state ────────────────────────────────────────────────────────────

const SEED_TABLE = [0xC0FFEE, 0xBADF00D, 0xDECAFBAD, 0xFACEFEED, 0x1337CAFE] as const

let themeIdx = 0
let intervalIdx = 1
let seedIdx = 0
let depthMaxOverride: number | null = null
let paused = false
let lastPattern: PatternMatch | null = null
let tickIntervalIdx = 2 // 50 ms = 20 target TPS
let fpsWarnIdx = 1 // 30 FPS
let depthViewModeIdx = 0
let depthPriceGroupIdx = 0
let chartModeIdx = 0
let rangeSizeIdx = 0

// Recording state. Hoisted alongside the mode flags so refreshLabels
// (called from applyTheme during init) can dereference them without a
// TDZ — the lifecycle TDZ trap that bit us on the seed-table hoist in
// CP18 still applies whenever new state participates in label rendering.
let recorder: TapeStore | null = null
let recorderPath: string | null = null
let recorderManifestPath: string | null = null
let bookRecorderPath: string | null = null
let recorderPreviewPath: string | null = null
let recorderCreatedAt: string | null = null
let bookRecorderBuffer: OrderBookSnapshot[] = []
let bookRecorderInflight: Promise<void> | null = null
let bookRecorderCount = 0
const BOOK_RECORD_BATCH = 200

// Timeframe rebuild state is read by refreshLabels(), which applyTheme()
// invokes during initialization. Keep it above the first applyTheme() call
// so the demo cannot trip a TDZ before the renderer is fully running.
let t = Date.now()
let currentBar = bucketOf(t)
let lastTradePrice: number | null = null
let recentTicks: Tick[] = []
let displayedBars: readonly OHLC[] = []
let sourceDiagnostics: DemoSourceDiagnostics = initialSourceDiagnosticsState

function applyTheme(): void {
  applyDemoTheme(layout, DESK_THEMES[themeIdx]!)
  refreshLabels()
}

function refreshLabels(): void {
  const t = DESK_THEMES[themeIdx]!
  const interval = INTERVALS_MS[intervalIdx]!
  const maxLabel = depthMaxOverride === null ? "auto" : depthMaxOverride.toString()
  const stateBadge = paused ? " · PAUSED" : ""
  const recBadge = recorder !== null ? " · ● REC" : ""
  const patternTag = lastPattern ? ` · ${formatPatternTag(lastPattern)}` : ""
  const seedTag = ` · seed=0x${SEED_TABLE[seedIdx]!.toString(16).toUpperCase()}`
  const targetTps = formatTargetTps(LIVE_TICK_INTERVAL_PRESETS_MS[tickIntervalIdx]!)
  const fpsWarn = FPS_WARN_PRESETS[fpsWarnIdx]!
  const depthMode = formatDepthViewMode(DEPTH_VIEW_MODES[depthViewModeIdx]!)
  const depthGroup = formatDepthPriceGroup(DEPTH_PRICE_GROUPS[depthPriceGroupIdx]!)
  const rebuildWindow = formatRebuildWindow(recentTicks.length, REBUILD_TICK_LIMIT)
  const chartMode = formatDemoChartMode(DEMO_CHART_MODES[chartModeIdx]!, DEMO_RANGE_SIZES[rangeSizeIdx]!)
  const sourceTag = formatDemoSourceArgs(sourceArgs)
  const sourceStatus = formatDeskSourceStatus()
  const statusTag = sourceStatus === null ? "" : ` · ${sourceStatus}`
  sourcePanel?.setSummary(summarizeSourceDiagnostics(sourceDiagnostics, { now: Date.now() }))
  title.content = `tape · ${sourceArgs.source === "synthetic" ? "DEMO" : sourceArgs.instrumentId} · ${sourceTag}${statusTag} · ${t.name}${seedTag} · ${interval}ms/${chartMode} · rebuild=${rebuildWindow} · target=${targetTps} TPS · warn=${fpsWarn} FPS · depth=${depthMode}/${depthGroup} · maxSize=${maxLabel}${stateBadge}${recBadge}${patternTag}`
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
  help.content = "q quit · t theme · m mode · n seed · i interval · [] tps · f fps · d depth · g group · r reset · c rec · +/- maxSize · p pause · s save"
  help.fg = t.help
}

applyTheme()
book.setViewMode(DEPTH_VIEW_MODES[depthViewModeIdx]!)
book.setPriceGroup(DEPTH_PRICE_GROUPS[depthPriceGroupIdx]!)

// ─── Synthetic stream (seeded — deterministic given a seed) ────────────────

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

function rememberTick(tick: Tick): void {
  recentTicks.push(tick)
  if (REBUILD_TICK_LIMIT !== null && recentTicks.length > REBUILD_TICK_LIMIT) {
    recentTicks = recentTicks.slice(recentTicks.length - REBUILD_TICK_LIMIT)
  }
}

function syncDerivedBars(lastPrice: number | null): void {
  const isLine = isLineDemoChartMode(DEMO_CHART_MODES[chartModeIdx]!)
  const liveScale = isLine ? lineChart.getScale() : candle.getScale()
  if (liveScale !== null) {
    yAxis.setScale(liveScale)
    livePriceLine.setMarker(lastPrice, liveScale)
  }
  infoBar.setBars(displayedBars)
  xAxis.setBars(displayedBars)
  volume.setBars(displayedBars)
}

function syncCandleVisualStyle(): void {
  candle.setStyle(candleStyleForDemoChartMode(DEMO_CHART_MODES[chartModeIdx]!))
}

function rebuildDisplayedBars(lastPrice: number | null): void {
  const interval = INTERVALS_MS[intervalIdx]!
  candle.setBarInterval(interval)
  xAxis.setBarInterval(interval)

  const rebuilt = rebuildDemoTimeframe(recentTicks, interval, t, {
    mode: DEMO_CHART_MODES[chartModeIdx]!,
    rangeSize: DEMO_RANGE_SIZES[rangeSizeIdx]!,
  })
  displayedBars = rebuilt.bars
  if (isLineDemoChartMode(DEMO_CHART_MODES[chartModeIdx]!)) {
    lineChart.visible = true
    candle.setBars([])
    lineChart.setData(rebuilt.bars.map(bar => bar.close))
  } else {
    lineChart.visible = false
    lineChart.setData([])
    syncCandleVisualStyle()
    candle.setBars(rebuilt.bars)
  }
  currentBar = rebuilt.currentBar

  const finalized = rebuilt.finalizedBars
  if (isLineDemoChartMode(DEMO_CHART_MODES[chartModeIdx]!)) {
    annotation.setBars([])
    lastPattern = null
  } else if (finalized.length >= 1) {
    annotation.setBars(finalized)
    const matches = classify(finalized)
    lastPattern = matches.length > 0 ? matches[0]! : null
  } else {
    annotation.setBars([])
    lastPattern = null
  }
  syncDerivedBars(lastPrice ?? rebuilt.lastPrice)
  refreshLabels()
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
let sourceLiveSession: DemoSourceLiveSession | null = null
let lastTickTs = t
seedFromSourcePreflight(deribitPreflight)

function shutdown(exitCode: number): void {
  if (!alive) return
  alive = false
  if (tickTimer !== undefined) clearInterval(tickTimer)
  sourceLiveSession?.close()
  // Best-effort: close any active recorder so its buffer hits disk.
  // Awaiting blocks the event loop briefly but the buffered window is
  // small (≤ flushThreshold) so this is sub-millisecond in practice.
  if (recorder !== null) {
    const r = recorder
    const bookPath = bookRecorderPath
    const previewPath = recorderPreviewPath
    recorder = null
    if (previewPath !== null) {
      try { writeRecordingPreview(previewPath) } catch (err) { logFatal("recording preview on shutdown", err) }
    }
    r.close().catch((err) => logFatal("recorder.close on shutdown", err))
    flushBookRecorder().catch((err) => logFatal("bookRecorder.close on shutdown", err))
    bookRecorderPath = bookPath
  }
  try { renderer.destroy() } catch { /* destroy is idempotent in spirit */ }
  process.exit(exitCode)
}

/**
 * Toggle tape-store recording. First call opens a fresh session directory at
 * `screenshots/tape-{seedHex}-{ISO}/`; second call closes it
 * (which flushes the in-memory buffer to disk). The flash on the
 * title bar is intentional — recording is a side-effecting operation
 * and the user should see acknowledgement immediately.
 */
async function toggleRecording(): Promise<void> {
  if (recorder === null) {
    const dir = process.env["TAPE_SCREENSHOT_DIR"] ?? "screenshots"
    const seedHex = SEED_TABLE[seedIdx]!.toString(16).toUpperCase()
    const stamp = new Date().toISOString().replace(/[:.]/g, "-")
    const paths = recordingPathsForSessionDir(join(dir, `tape-${seedHex}-${stamp}`))
    mkdirSync(paths.sessionDir, { recursive: true })
    recorderPath = paths.tickPath
    recorderManifestPath = paths.manifestPath
    bookRecorderPath = paths.bookPath
    recorderPreviewPath = paths.previewPath
    const createdAt = new Date().toISOString()
    recorderCreatedAt = createdAt
    bookRecorderBuffer = []
    bookRecorderCount = 0
    try {
      writeFileSync(bookRecorderPath, "")
      const reviewMeta = recordingReviewMetadataFromEnv()
      writeRecordingManifest(recorderManifestPath, {
        createdAt,
        tickPath: "recording.jsonl",
        bookPath: "recording.book.jsonl",
        tsIndexPath: "recording.jsonl.tsidx",
        previewPath: "preview.png",
        symbol: sourceArgs.source === "synthetic" ? "DEMO" : sourceArgs.instrumentId,
        ...recordingSourceMetadata(),
        ...reviewMeta,
        tags: recordingTags(reviewMeta.tags),
      })
      recorder = await TapeStore.open(recorderPath, {
        flushIntervalMs: 250,
        flushThreshold: 200,
      })
      flashTitle(`recording → ${recorderManifestPath}`, DESK_THEMES[themeIdx]!.candle.bull)
    } catch (err) {
      logFatal("toggleRecording.open", err)
      recorder = null
      recorderPath = null
      recorderManifestPath = null
      bookRecorderPath = null
      recorderPreviewPath = null
      recorderCreatedAt = null
      bookRecorderBuffer = []
    }
  } else {
    const r = recorder
    const path = recorderPath
    const manifestPath = recorderManifestPath
    const bookPath = bookRecorderPath
    const previewPath = recorderPreviewPath
    const createdAt = recorderCreatedAt
    recorder = null
    recorderPath = null
    recorderManifestPath = null
    bookRecorderPath = null
    recorderPreviewPath = null
    recorderCreatedAt = null
    try {
      // Capture count BEFORE close — count() includes buffered ticks
      // that close() will flush, so the returned number is exactly
      // what ends up on disk.
      const count = await r.count()
      let previewMeta: { width: number, height: number } | null = null
      if (previewPath !== null) {
        previewMeta = writeRecordingPreview(previewPath)
      }
      await flushBookRecorder(bookPath)
      await r.close()
      if (manifestPath !== null && createdAt !== null) {
        const reviewMeta = recordingReviewMetadataFromEnv()
        writeRecordingManifest(manifestPath, {
          createdAt,
          endedAt: new Date().toISOString(),
          tickPath: "recording.jsonl",
          bookPath: "recording.book.jsonl",
          tsIndexPath: "recording.jsonl.tsidx",
          previewPath: "preview.png",
          ...(previewMeta !== null ? { previewWidth: previewMeta.width, previewHeight: previewMeta.height } : {}),
          tickCount: count,
          bookCount: bookRecorderCount,
          symbol: sourceArgs.source === "synthetic" ? "DEMO" : sourceArgs.instrumentId,
          ...recordingSourceMetadata(),
          ...reviewMeta,
          tags: recordingTags(reviewMeta.tags),
        })
      }
      flashTitle(`recorded ${count} ticks + ${bookRecorderCount} books → ${manifestPath ?? path}`, DESK_THEMES[themeIdx]!.candle.bull)
    } catch (err) {
      logFatal("toggleRecording.close", err)
    }
  }
  refreshLabels()
}

function recordingTags(extra: readonly string[] = []): readonly string[] {
  const sourceTag = `source:${sourceArgs.source}`
  const instrumentTag = `instrument:${sourceArgs.instrumentId}`
  return Array.from(new Set([sourceTag, instrumentTag, ...extra]))
}

function recordingSourceMetadata(): { source: string, instrumentId: string, currency?: string } {
  return {
    source: sourceArgs.source,
    instrumentId: sourceArgs.source === "synthetic" ? "DEMO" : sourceArgs.instrumentId,
    ...(sourceArgs.source === "deribit" ? { currency: sourceArgs.currency } : {}),
  }
}

function writeRecordingPreview(path: string): { width: number, height: number } {
  const frame = captureFrame(renderer.currentRenderBuffer)
  const png = renderFrameToPng(frame, { cellWidth: 8, cellHeight: 16 })
  writeFileSync(path, png)
  return { width: frame.width * 8, height: frame.height * 16 }
}

function recordBookSnapshot(snapshot: OrderBookSnapshot): void {
  if (bookRecorderPath === null) return
  bookRecorderBuffer.push(snapshot)
  if (bookRecorderBuffer.length >= BOOK_RECORD_BATCH) {
    void flushBookRecorder().catch((err) => logFatal("bookRecorder.flush", err))
  }
}

function applyBookSnapshot(snapshot: OrderBookSnapshot): void {
  book.setBook({ bids: snapshot.bids, asks: snapshot.asks })
  recordBookSnapshot(snapshot)
  perfHud.poke()
}

async function flushBookRecorder(pathOverride?: string | null): Promise<void> {
  if (bookRecorderInflight !== null) await bookRecorderInflight
  const path = pathOverride ?? bookRecorderPath
  if (path === null || bookRecorderBuffer.length === 0) return

  const pending = bookRecorderBuffer
  bookRecorderBuffer = []
  bookRecorderInflight = (async () => {
    try {
      await appendBookSnapshotsJsonl(path, pending)
      bookRecorderCount += pending.length
    } catch (err) {
      bookRecorderBuffer = pending.concat(bookRecorderBuffer)
      throw err
    } finally {
      bookRecorderInflight = null
    }
  })()
  await bookRecorderInflight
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
  if (!alive || paused || sourceArgs.source !== "synthetic") return
  const tick = nextTick()
  const liveBook = bookEvolver.next(tick.price)
  applyBookSnapshot({
    ts: tick.ts,
    symbol: tick.symbol,
    asks: liveBook.asks,
    bids: liveBook.bids,
  })
  applyTickToPanels(tick, true)
}

function applyTickToPanels(tick: Tick, inferSide: boolean): void {
  rememberTick(tick)
  lastTickTs = tick.ts
  rebuildDisplayedBars(tick.price)
  // TradeTape side inference: ticks above the previous print are
  // buyer-initiated (took the ask), ticks below are seller-initiated
  // (took the bid), unchanged are neutral. The synthetic generator
  // doesn't emit `side`, so the demo derives it here. Real feeds
  // should pass through `tick.side` directly.
  const inferredSide: Tick["side"] | undefined = inferSide
    ? (
    lastTradePrice === null ? undefined
    : tick.price > lastTradePrice ? "ask"
    : tick.price < lastTradePrice ? "bid"
    : "trade"
      )
    : tick.side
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
  const themeName = DESK_THEMES[themeIdx]!.name
  const filename = `tape-${themeName}-${ts}.png`
  const path = join(dir, filename)
  writeFileSync(path, png)

  flashTitle(`saved → ${path}`, DESK_THEMES[themeIdx]!.candle.bull)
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
  lineChart.visible = false
  lineChart.setData([])
  volume.setBars([])
  annotation.setBars([])
  infoBar.setBars([])
  xAxis.setBars([])
  yAxis.setScale({ min: 99.5, max: 100.5 })
  livePriceLine.setMarker(null, null)
  depthMaxOverride = null
  book.setMaxSize(null)
  book.setBook({ asks: [], bids: [] })
  tradeTape.clear()
  lastTradePrice = null
  lastTickTs = t
  recentTicks = []
  displayedBars = []
  lastPattern = null
}

function seedFromSourcePreflight(result: DeribitPreflightResult | null): void {
  if (result === null) return
  for (const tick of result.sample.ticks) {
    rememberTick(tick)
    tradeTape.push(tick)
    lastTradePrice = tick.price
    lastTickTs = tick.ts
  }
  const snapshot = result.sample.books.at(-1)
  if (snapshot !== undefined) {
    book.setBook({ bids: snapshot.bids, asks: snapshot.asks })
  }
  rebuildDisplayedBars(lastTradePrice)
}

function initialDeskSourceDiagnostics(result: DeribitPreflightResult | null): DemoSourceDiagnostics {
  if (sourceArgs.source === "synthetic") return initialSourceDiagnostics("synthetic")
  const diagnostics = initialSourceDiagnostics("preflight")
  return result === null ? diagnostics : sourceDiagnosticsWithSample(diagnostics, result.sample)
}

function formatDeskSourceStatus(): string | null {
  if (sourceArgs.source === "synthetic") return null
  return formatSourceDiagnostics(sourceDiagnostics, { now: Date.now() })
}

async function startLiveSourceIfNeeded(): Promise<void> {
  if (sourceArgs.source !== "deribit") return
  sourceDiagnostics = sourceDiagnosticsWithPhase(sourceDiagnostics, "connecting")
  refreshLabels()
  const adapter = await createDeribitDemoSource()
  if (!alive) return
  sourceDiagnostics = sourceDiagnosticsWithPhase(sourceDiagnostics, "live")
  sourceLiveSession = startSourceLive(adapter, {
    instrumentId: sourceArgs.instrumentId,
    depth: sourceArgs.depth,
    onTick: tick => {
      if (!alive || paused) return
      sourceDiagnostics = sourceDiagnosticsWithEvent(sourceDiagnostics, "trades", tick.ts)
      applyTickToPanels(tick, false)
      refreshLabels()
    },
    onBook: snapshot => {
      if (!alive || paused) return
      sourceDiagnostics = sourceDiagnosticsWithEvent(sourceDiagnostics, "books", snapshot.ts ?? null)
      applyBookSnapshot(snapshot)
      refreshLabels()
    },
    onError: (err, stream) => {
      sourceDiagnostics = sourceDiagnosticsWithError(sourceDiagnostics, stream, err)
      appendSourceError(stream, err)
      refreshLabels()
    },
  })
  void sourceLiveSession.done.then(() => {
    if (!alive) return
    sourceDiagnostics = sourceDiagnosticsWithPhase(sourceDiagnostics, "stopped")
    refreshLabels()
  })
}

function appendSourceError(stream: "trades" | "books", err: unknown): void {
  const ts = new Date().toISOString()
  const stack = err instanceof Error ? err.stack ?? err.message : String(err)
  try {
    appendFileSync(ERR_LOG, `\n[${ts}] source ${stream}\n${stack}\n`)
  } catch { /* ignore diagnostics write failure */ }
}

void startLiveSourceIfNeeded().catch((err) => {
  sourceDiagnostics = sourceDiagnosticsWithError(sourceDiagnostics, "trades", err)
  appendSourceError("trades", err)
  refreshLabels()
})

// ─── Hotkeys ───────────────────────────────────────────────────────────────

renderer.keyInput.on("keypress", (event) => {
  switch (event.name) {
    case "q":
      shutdown(0)
      return

    case "t":
      themeIdx = (themeIdx + 1) % DESK_THEMES.length
      applyTheme()
      return

    case "i":
      intervalIdx = (intervalIdx + 1) % INTERVALS_MS.length
      rebuildDisplayedBars(lastTradePrice)
      return

    case "m":
      if (DEMO_CHART_MODES[chartModeIdx] === "range") {
        rangeSizeIdx = (rangeSizeIdx + 1) % DEMO_RANGE_SIZES.length
        if (rangeSizeIdx === 0) chartModeIdx = 0
      } else {
        chartModeIdx = (chartModeIdx + 1) % DEMO_CHART_MODES.length
      }
      rebuildDisplayedBars(lastTradePrice)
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

    case "p":
      paused = !paused
      refreshLabels()
      return

    case "f":
      fpsWarnIdx = cyclePresetIndex(FPS_WARN_PRESETS.length, fpsWarnIdx)
      perfHud.setWarnFps(FPS_WARN_PRESETS[fpsWarnIdx]!)
      refreshLabels()
      return

    case "d":
      depthViewModeIdx = cyclePresetIndex(DEPTH_VIEW_MODES.length, depthViewModeIdx)
      book.setViewMode(DEPTH_VIEW_MODES[depthViewModeIdx]!)
      refreshLabels()
      return

    case "g":
      depthPriceGroupIdx = cyclePresetIndex(DEPTH_PRICE_GROUPS.length, depthPriceGroupIdx)
      book.setPriceGroup(DEPTH_PRICE_GROUPS[depthPriceGroupIdx]!)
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
