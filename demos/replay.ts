/**
 * Replay demo — feeds a JSONL tick fixture through the same renderables
 * the live `desk.ts` demo uses, at wall-clock pace by default.
 *
 *   bun run demos/replay.ts screenshots/tape-C0FFEE-2026-05-07T...
 *   bun run demos/replay.ts screenshots/tape-C0FFEE-2026-05-07T.../recording.tape.json
 *   bun run demos/replay.ts screenshots/tape-C0FFEE-2026-05-07T...jsonl
 *   bun run demos/replay.ts --latest    # newest session in screenshots/
 *   bun run demos/replay.ts --list      # recent sessions in screenshots/
 *   bun run demos/replay.ts --list --thumbs
 *   bun run demos/replay.ts --list --tag=breakout --search=close
 *   bun run demos/replay.ts --pick      # interactive recording picker
 *   bun run demos/replay.ts --pick=2 --tag=breakout
 *   bun run demos/replay.ts --pack screenshots/tape-OLD.jsonl
 *   bun run demos/replay.ts --pack screenshots/tape-OLD.jsonl --force
 *   bun run demos/replay.ts --pack screenshots/tape-OLD.jsonl --move
 *   bun run demos/replay.ts --pack screenshots/tape-OLD.jsonl --out=review/
 *   bun run demos/replay.ts --pack screenshots/tape-OLD.jsonl --tag=review --note="breakout"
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
 *   m              cycle chart mode (candles / box / OHLC / HA / line / range)
 *   p              pause / resume
 *   < / >          slower / faster (halves / doubles speed)
 *   f              cycle FPS warning threshold
 *   d              toggle depth mode (per-level ↔ cumulative)
 *   g              cycle depth price grouping (raw / 0.01 / 0.1 / 1)
 *   r              restart playback from the beginning
 *   s              save current frame as PNG into screenshots/
 */

import {
  createCliRenderer, type RGBA,
} from "@opentui/core"
import { writeFileSync, mkdirSync, existsSync, appendFileSync } from "node:fs"
import { basename, join } from "node:path"
import { createInterface } from "node:readline/promises"
import { stdin as input, stdout as output } from "node:process"
import { FPS_WARN_PRESETS, cyclePresetIndex } from "./perf-controls.ts"
import {
  BAR_INTERVAL_MS,
  REPLAY_THEMES,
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
  findLatestRecordingSession,
  listRecordingSessions,
  packageFlatRecordingSession,
  ReplayInputError,
  resolveReplayTarget,
  validateReplayTicks,
  type ReplayTarget,
} from "./replay-files.ts"
import { ReplayBookCursor } from "./replay-book-cursor.ts"
import {
  filterRecordingSessions,
  formatRecordingPickerWindow,
  formatRecordingSessionLine,
  formatRecordingSessionThumbnail,
  moveRecordingPickerIndex,
  parseRecordingPickerAction,
  pickRecordingSession,
} from "./replay-list.ts"
import {
  DEMO_CHART_MODES,
  DEMO_RANGE_SIZES,
  candleStyleForDemoChartMode,
  formatDemoChartMode,
  isLineDemoChartMode,
  rebuildDemoTimeframe,
} from "./timeframe-controls.ts"
import {
  captureFrame, renderFrameToPng,
  classify,
  syntheticBookEvolver,
  loadTicksJsonl,
  type SyntheticBookEvolver,
} from "../src/index.ts"
import type {
  Tick, OHLC, PatternMatch, OrderBookSnapshot,
} from "../src/index.ts"

const REPLAY_INTERVALS_MS = [250, BAR_INTERVAL_MS, 1000] as const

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
  readonly path: string | null
  readonly fast: boolean
  readonly list: boolean
  readonly latest: boolean
  readonly pack: boolean
  readonly force: boolean
  readonly move: boolean
  readonly thumbs: boolean
  readonly ansiThumbs: boolean
  readonly pick: number | "interactive" | null
  readonly notes: string | null
  readonly search: string | null
  readonly tags: readonly string[]
  readonly outDir: string | null
  readonly speed: number
}

function parseArgs(argv: ReadonlyArray<string>): ReplayArgs {
  const positional: string[] = []
  let fast = false
  let list = false
  let latest = false
  let pack = false
  let force = false
  let move = false
  let thumbs = false
  let ansiThumbs = false
  let pick: number | "interactive" | null = null
  let notes: string | null = null
  let search: string | null = null
  const tags: string[] = []
  let outDir: string | null = null
  let speed = 1
  for (const arg of argv.slice(2)) {
    if (arg === "--fast") { fast = true; continue }
    if (arg === "--list") { list = true; continue }
    if (arg === "--latest") { latest = true; continue }
    if (arg === "--pack") { pack = true; continue }
    if (arg === "--force") { force = true; continue }
    if (arg === "--move") { move = true; continue }
    if (arg === "--thumbs") { thumbs = true; continue }
    if (arg === "--ansi-thumbs" || arg === "--thumbs=ansi") { thumbs = true; ansiThumbs = true; continue }
    if (arg === "--thumbs=text" || arg === "--thumbs=metadata") { thumbs = true; ansiThumbs = false; continue }
    if (arg === "--pick") { pick = "interactive"; continue }
    if (arg.startsWith("--pick=")) {
      const n = Number(arg.slice("--pick=".length))
      if (Number.isInteger(n) && n > 0) pick = n
      continue
    }
    if (arg.startsWith("--out=")) { outDir = arg.slice("--out=".length); continue }
    if (arg.startsWith("--note=")) { notes = arg.slice("--note=".length); continue }
    if (arg.startsWith("--search=")) { search = arg.slice("--search=".length); continue }
    if (arg.startsWith("--tag=")) { tags.push(arg.slice("--tag=".length)); continue }
    if (arg.startsWith("--speed=")) {
      const n = Number(arg.slice("--speed=".length))
      if (Number.isFinite(n) && n > 0) speed = n
      continue
    }
    if (arg.startsWith("-")) continue
    positional.push(arg)
  }
  if (positional.length === 0 && !latest && !list && pick === null) {
    process.stderr.write(
      "usage: bun run demos/replay.ts <path.tape.json | path.jsonl | session-dir | --latest | --list | --pick[=N] | --pack path> [--fast | --speed=N | --force | --move | --out=DIR | --thumbs | --ansi-thumbs | --note=TEXT | --tag=TAG | --search=TEXT]\n",
    )
    process.exit(2)
  }
  return { path: positional[0] ?? null, fast, list, latest, pack, force, move, thumbs, ansiThumbs, pick, notes, search, tags, outDir, speed }
}

const args = parseArgs(process.argv)
const recordingRoot = process.env["TAPE_SCREENSHOT_DIR"] ?? "screenshots"
if (args.list) {
  const sessions = filterRecordingSessions(listRecordingSessions(recordingRoot), {
    tags: args.tags,
    query: args.search,
  })
  if (sessions.length === 0) {
    process.stderr.write(`replay: no recording sessions found under ${recordingRoot}\n`)
    process.exit(2)
  }
  for (const [idx, session] of sessions.slice(0, 10).entries()) {
    process.stdout.write(`${formatRecordingSessionLine(idx + 1, session)}\n`)
    if (args.thumbs) {
      process.stdout.write(`${formatRecordingSessionThumbnail(session, { mode: args.ansiThumbs ? "ansi" : "metadata" })}\n`)
    }
  }
  process.exit(0)
}

if (args.pack) {
  if (args.path === null) {
    process.stderr.write("pack: pass a flat tick JSONL or .tape.json manifest path\n")
    process.exit(2)
  }
  try {
    const packed = packageFlatRecordingSession(args.path, {
      overwrite: args.force,
      move: args.move,
      ...(args.outDir !== null ? { outputDir: args.outDir } : {}),
      ...(args.notes !== null ? { notes: args.notes } : {}),
      ...(args.tags.length > 0 ? { tags: args.tags } : {}),
    })
    process.stdout.write(`${args.move ? "moved" : "packed"} → ${packed.sessionDir}\n`)
  } catch (err) {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`)
    process.exit(2)
  }
  process.exit(0)
}

const replayPath = args.latest
  ? findLatestRecordingSession(recordingRoot)
  : args.pick !== null
    ? await pickReplayPath(recordingRoot, args.pick, args.tags, args.search, args.thumbs, args.ansiThumbs)
    : args.path

if (replayPath === null) {
  process.stderr.write(
    "replay: no recording sessions found.\n" +
    "       Record one from desk.ts with c, or pass a session directory / manifest / tick JSONL path.\n",
  )
  process.exit(2)
}

let replayTarget: ReplayTarget
try {
  replayTarget = resolveReplayTarget(replayPath)
} catch (err) {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`)
  process.exit(2)
}

if (!existsSync(replayTarget.tickPath)) {
  process.stderr.write(`replay: file not found: ${replayTarget.tickPath}\n`)
  process.exit(2)
}

async function pickReplayPath(
  rootDir: string,
  index: number | "interactive",
  tags: readonly string[],
  query: string | null,
  thumbs: boolean,
  ansiThumbs: boolean,
): Promise<string | null> {
  const allSessions = listRecordingSessions(rootDir)
  let currentQuery = query
  let sessions = filterRecordingSessions(allSessions, { tags, query: currentQuery })
  if (index === "interactive") {
    if (sessions.length === 0) {
      process.stderr.write(`replay: no recording sessions found under ${rootDir}\n`)
      process.exit(2)
    }
    let selectedIndex = 1
    const rl = createInterface({ input, output })
    try {
      while (true) {
        process.stdout.write(`${formatRecordingPickerWindow(sessions, selectedIndex, {
          thumbs,
          thumbnailMode: ansiThumbs ? "ansi" : "metadata",
        })}\n`)
        const queryLabel = currentQuery === null || currentQuery.trim().length === 0 ? "" : ` search=${currentQuery.trim()}`
        const answer = await rl.question(`pick recording${queryLabel} (enter select, j/k, u/d page, /search, q): `)
        const action = parseRecordingPickerAction(answer)
        if (action.kind === "confirm") {
          index = selectedIndex
          break
        }
        if (action.kind === "first") {
          selectedIndex = 1
          continue
        }
        if (action.kind === "last") {
          selectedIndex = Math.max(1, sessions.length)
          continue
        }
        if (action.kind === "pick") {
          index = action.index
          break
        }
        if (action.kind === "move") {
          selectedIndex = moveRecordingPickerIndex(selectedIndex, action.delta, sessions.length)
          continue
        }
        if (action.kind === "page") {
          selectedIndex = moveRecordingPickerIndex(selectedIndex, action.delta * 10, sessions.length)
          continue
        }
        if (action.kind === "search") {
          currentQuery = action.query
          sessions = filterRecordingSessions(allSessions, { tags, query: currentQuery })
          selectedIndex = 1
          if (sessions.length === 0) {
            process.stdout.write(`replay: no recordings match ${currentQuery === null ? "current filters" : JSON.stringify(currentQuery)}\n`)
            sessions = filterRecordingSessions(allSessions, { tags, query })
            currentQuery = query
          }
          continue
        }
        if (action.kind === "quit") {
          process.stdout.write("replay: picker cancelled\n")
          process.exit(0)
        }
        process.stdout.write(`replay: invalid selection: ${answer.trim()}\n`)
      }
    } finally {
      rl.close()
    }
  }
  const picked = pickRecordingSession(sessions, index)
  if (picked === null) {
    process.stderr.write(
      `replay: no recording at filtered index ${index} under ${rootDir} (${sessions.length} matching sessions)\n`,
    )
    process.exit(2)
  }
  return picked.sessionDir
}

// Eager load. Replay fixtures are typically <100 MB; streaming variants
// are a tape-store v1 concern.
let ticks: Tick[]
try {
  ticks = await loadTicksJsonl(replayTarget.tickPath)
  validateReplayTicks(ticks, replayTarget.tickPath)
} catch (err) {
  if (err instanceof ReplayInputError) {
    process.stderr.write(`${err.message}\n`)
  } else {
    process.stderr.write(`replay: could not read tick JSONL ${replayTarget.tickPath}: ${String(err)}\n`)
  }
  process.exit(2)
}
if (ticks.length === 0) {
  process.stderr.write(`replay: no ticks in ${replayTarget.tickPath}\n`)
  process.exit(2)
}

async function openRecordedBookCursor(): Promise<ReplayBookCursor | null> {
  if (replayTarget.bookPath === undefined || !existsSync(replayTarget.bookPath)) return null
  return ReplayBookCursor.open(replayTarget.bookPath)
}

let recordedBookCursor: ReplayBookCursor | null = null
if (replayTarget.bookPath !== undefined && existsSync(replayTarget.bookPath)) {
  try {
    recordedBookCursor = await openRecordedBookCursor()
  } catch (err) {
    if (err instanceof ReplayInputError) {
      process.stderr.write(`${err.message}\n`)
    } else {
      process.stderr.write(`replay: could not read book JSONL ${replayTarget.bookPath}: ${String(err)}\n`)
    }
    process.exit(2)
  }
}

// ─── Mode flags (hoisted so refreshLabels won't TDZ) ───────────────────────

let themeIdx = 0
let paused = false
let speed = args.fast ? Infinity : args.speed
let cursor = 0 // index into ticks[]
let lastPattern: PatternMatch | null = null
let fpsWarnIdx = 1 // 30 FPS
let depthViewModeIdx = 0
let depthPriceGroupIdx = 0
let intervalIdx = 1
let chartModeIdx = 0
let rangeSizeIdx = 0

// ─── Renderer + layout ─────────────────────────────────────────────────────

const renderer = await createCliRenderer({ exitOnCtrlC: true })

const layout = createDemoLayout(renderer, {
  symbol: ticks[0]!.symbol,
  barIntervalMs: REPLAY_INTERVALS_MS[intervalIdx]!,
  perfMaxEvents: 8_000,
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
  perfMonitor,
  perfHud,
} = layout

// ─── Theme application ────────────────────────────────────────────────────

function applyTheme(): void {
  applyDemoTheme(layout, REPLAY_THEMES[themeIdx]!)
  refreshLabels()
}

function refreshLabels(): void {
  const t = REPLAY_THEMES[themeIdx]!
  const stateBadge = paused ? " · PAUSED" : ""
  const speedBadge = speed === Infinity ? " · MAX" : ` · ${speed}x`
  const fpsWarn = FPS_WARN_PRESETS[fpsWarnIdx]!
  const patternTag = lastPattern ? ` · ${formatPatternTag(lastPattern)}` : ""
  const progress = `${cursor}/${ticks.length}`
  const rebuild = `${cursor}/played`
  const fileTag = basename(replayTarget.manifestPath ?? replayTarget.tickPath)
  const bookBadge = recordedBookCursor === null ? "" : ` · books=stream:${recordedBookCursor.getReadCount()}`
  const interval = REPLAY_INTERVALS_MS[intervalIdx]!
  const depthMode = formatDepthViewMode(DEPTH_VIEW_MODES[depthViewModeIdx]!)
  const depthGroup = formatDepthPriceGroup(DEPTH_PRICE_GROUPS[depthPriceGroupIdx]!)
  const chartMode = formatDemoChartMode(DEMO_CHART_MODES[chartModeIdx]!, DEMO_RANGE_SIZES[rangeSizeIdx]!)
  title.content =
    `tape · REPLAY · ${fileTag} · ${progress}${bookBadge}${speedBadge} · ${interval}ms/${chartMode} · rebuild=${rebuild} · warn=${fpsWarn} FPS · depth=${depthMode}/${depthGroup}${stateBadge}${patternTag}`
  if (lastPattern && lastPattern.bullish === true) title.fg = t.candle.bull
  else if (lastPattern && lastPattern.bullish === false) title.fg = t.candle.bear
  else title.fg = t.title
  help.content = "q quit · t theme · m mode · i interval · p pause · < > speed · f fps · d depth · g group · r restart · s save"
  help.fg = t.help
}

applyTheme()
book.setViewMode(DEPTH_VIEW_MODES[depthViewModeIdx]!)
book.setPriceGroup(DEPTH_PRICE_GROUPS[depthPriceGroupIdx]!)

// ─── Book stream derived from playback ─────────────────────────────────────
//
// New recordings can include a sibling .book.jsonl stream. Older tick-only
// fixtures still get deterministic synthetic books derived from the first
// tick, preserving snapshot compatibility and replay ergonomics.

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
let displayedBars: readonly OHLC[] = []

function bucketOf(ts: number): number {
  const interval = REPLAY_INTERVALS_MS[intervalIdx]!
  return Math.floor(ts / interval) * interval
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

function rebuildDisplayedBars(sourceTicks: ReadonlyArray<Tick>, lastPrice: number | null): void {
  const interval = REPLAY_INTERVALS_MS[intervalIdx]!
  candle.setBarInterval(interval)
  xAxis.setBarInterval(interval)

  const rebuilt = rebuildDemoTimeframe(sourceTicks, interval, ticks[0]!.ts, {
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

function shutdown(exitCode: number): void {
  if (!alive) return
  alive = false
  try { renderer.destroy() } catch { /* */ }
  process.exit(exitCode)
}
process.on("SIGINT",  () => shutdown(0))
process.on("SIGTERM", () => shutdown(0))

async function applyTick(tick: Tick): Promise<void> {
  if (!alive) return
  rebuildDisplayedBars(ticks.slice(0, cursor + 1), tick.price)
  book.setBook(await bookForTick(tick))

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

async function bookForTick(tick: Tick): Promise<{ asks: OrderBookSnapshot["asks"], bids: OrderBookSnapshot["bids"] }> {
  if (recordedBookCursor === null) return bookEvolver.next(tick.price)
  const snapshot = await recordedBookCursor.advanceTo(tick.ts)
  if (snapshot === null) return bookEvolver.next(tick.price)
  return { asks: snapshot.asks, bids: snapshot.bids }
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
    await applyTick(tick)
    cursor++
    refreshLabels()

    if (cursor >= ticks.length) break
    if (speed === Infinity) continue

    const dt = (ticks[cursor]!.ts - prev.ts) / speed
    if (dt > 0) await sleep(Math.min(dt, MAX_INTER_TICK_WAIT_MS))
  }
  if (alive) {
    flashTitle("playback complete (press r to restart)", REPLAY_THEMES[themeIdx]!.candle.bull, 3000)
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

async function restartPlayback(): Promise<void> {
  cursor = 0
  lastTradePrice = null
  lastPattern = null
  recordedBookCursor = await openRecordedBookCursor()
  candle.setBars([])
  lineChart.visible = false
  lineChart.setData([])
  candle.setBarInterval(REPLAY_INTERVALS_MS[intervalIdx]!)
  xAxis.setBarInterval(REPLAY_INTERVALS_MS[intervalIdx]!)
  volume.setBars([])
  annotation.setBars([])
  infoBar.setBars([])
  xAxis.setBars([])
  yAxis.setScale({ min: 99.5, max: 100.5 })
  livePriceLine.setMarker(null, null)
  displayedBars = []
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
      themeIdx = (themeIdx + 1) % REPLAY_THEMES.length
      applyTheme()
      return
    case "i":
      intervalIdx = cyclePresetIndex(REPLAY_INTERVALS_MS.length, intervalIdx)
      rebuildDisplayedBars(ticks.slice(0, cursor), lastTradePrice)
      return
    case "m":
      if (DEMO_CHART_MODES[chartModeIdx] === "range") {
        rangeSizeIdx = (rangeSizeIdx + 1) % DEMO_RANGE_SIZES.length
        if (rangeSizeIdx === 0) chartModeIdx = 0
      } else {
        chartModeIdx = (chartModeIdx + 1) % DEMO_CHART_MODES.length
      }
      rebuildDisplayedBars(ticks.slice(0, cursor), lastTradePrice)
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
    case "r":
      void restartPlayback().then(() => {
        // Loop drives itself if cursor was at end; otherwise it's already
        // running and will pick up the new cursor next iteration.
        if (cursor === 0 && !alive === false) {
          void playbackLoop().catch((err) => logFatal("restart playbackLoop", err))
        }
      }).catch((err) => logFatal("restartPlayback", err))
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
  const path = join(dir, `replay-${basename(replayTarget.tickPath, ".jsonl")}-${ts}.png`)
  writeFileSync(path, png)
  flashTitle(`saved → ${path}`, REPLAY_THEMES[themeIdx]!.candle.bull)
}
