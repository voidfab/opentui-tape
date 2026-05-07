/**
 * Smoke demo for opentui-tape.
 *
 * Layout (flexbox via @opentui/core):
 *
 *   ┌───────── title bar ────────────────────────────────────┐
 *   │ tape · DEMO · <theme> · <interval>ms bars · <state>     │
 *   ├──────────────────────────────────────────────┬─────────┤
 *   │                                              │ depth   │
 *   │ candle chart (flex-grow)                     │ ladder  │
 *   │                                              │ (18 w)  │
 *   ├──────────────────────────────────────────────┤         │
 *   │ volume sparkline — width matches candle      │         │
 *   ├──────────────────────────────────────────────┴─────────┤
 *   │ q quit · t theme · i interval · r reset · p pause · s save │
 *   └────────────────────────────────────────────────────────┘
 *
 * Hotkeys:
 *   q              quit
 *   t              cycle theme (default → bloomberg → phosphor)
 *   i              cycle bar interval (250 / 500 / 1000 ms)
 *   r              reset price walk + clear panels
 *   + / -          adjust depth ladder maxSize (auto by default)
 *   p              pause / resume the synthetic tick stream
 *   s              save current frame as PNG into screenshots/
 */

import {
  createCliRenderer, BoxRenderable, TextRenderable, RGBA,
} from "@opentui/core"
import { writeFileSync, mkdirSync, existsSync } from "node:fs"
import { join } from "node:path"
import {
  Candle, Sparkline, DepthLadder,
  captureFrame, renderFrameToPng,
} from "../src/index.ts"
import type {
  Tick, DepthLevel, CandleTheme, SparkTheme, DepthTheme,
} from "../src/index.ts"

// ─── Theme presets ─────────────────────────────────────────────────────────

interface ThemeBundle {
  readonly name: string
  readonly candle: CandleTheme
  readonly spark:  SparkTheme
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
    spark: {
      fg: RGBA.fromValues(0.30, 0.95, 0.60, 1),
      bg: RGBA.fromValues(0,    0,    0,    1),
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
    spark: {
      fg: RGBA.fromValues(1.00, 0.55, 0.10, 1),
      bg: RGBA.fromValues(0,    0,    0,    1),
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
    spark: {
      fg: RGBA.fromValues(0.30, 0.95, 0.60, 1),
      bg: RGBA.fromValues(0,    0.04, 0.02, 1),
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

const contentRow = new BoxRenderable(renderer.root.ctx, {
  id: "contentRow",
  flexDirection: "row",
  width: "100%",
  flexGrow: 1,
  marginTop: 1,
})
root.add(contentRow)

const leftCol = new BoxRenderable(renderer.root.ctx, {
  id: "leftCol",
  flexDirection: "column",
  flexGrow: 1,
  height: "100%",
})
contentRow.add(leftCol)

const candle = new Candle(renderer.root.ctx, {
  id: "candle",
  width: "100%",
  flexGrow: 1,
  barInterval: INTERVALS_MS[1],
})
leftCol.add(candle)

const volume = new Sparkline(renderer.root.ctx, {
  id: "volume",
  width: "100%",
  height: 4,
})
leftCol.add(volume)

const depth = new DepthLadder(renderer.root.ctx, {
  id: "depth",
  width: 18,
  height: "100%",
  marginLeft: 1,
})
contentRow.add(depth)

const help = new TextRenderable(renderer.root.ctx, {
  id: "help",
  width: "100%",
  height: 1,
  content: "",
  marginTop: 1,
})
root.add(help)

// ─── Live state ────────────────────────────────────────────────────────────

let themeIdx = 0
let intervalIdx = 1
let depthMaxOverride: number | null = null
let paused = false

function applyTheme(): void {
  const t = THEMES[themeIdx]!
  candle.setTheme(t.candle)
  volume.setTheme(t.spark)
  depth.setTheme(t.depth)
  refreshLabels()
}

function refreshLabels(): void {
  const t = THEMES[themeIdx]!
  const interval = INTERVALS_MS[intervalIdx]!
  const maxLabel = depthMaxOverride === null ? "auto" : depthMaxOverride.toString()
  const stateBadge = paused ? " · PAUSED" : ""
  title.content = `tape · DEMO · ${t.name} · ${interval}ms bars · maxSize=${maxLabel}${stateBadge}`
  title.fg = t.title
  help.content = "q quit · t theme · i interval · r reset · +/- maxSize · p pause · s save"
  help.fg = t.help
}

applyTheme()

// ─── Synthetic stream ──────────────────────────────────────────────────────

const TICK_INTERVAL = 50
let price = 100.0
let t = Date.now()
let currentBar = bucketOf(t)
let currentVolume = 0

/**
 * Synthetic order book state.
 *
 * Sizes follow a realistic distribution: peak liquidity near the mid,
 * exponential decay toward the wings. Plus mean-reverting noise so the
 * book "breathes" frame to frame instead of being a static envelope.
 */
const BOOK_DEPTH = 5
const BOOK_PEAK_SIZE = 35      // approximate size at level 1 (closest to mid)
const BOOK_DECAY = 0.45        // size *= exp(-DECAY * level_distance)
const BOOK_NOISE = 4           // additive jitter per tick
const BOOK_MEAN_REVERSION = 0.4 // pull toward target each tick

const bookState = {
  asks: new Array<number>(BOOK_DEPTH).fill(BOOK_PEAK_SIZE),
  bids: new Array<number>(BOOK_DEPTH).fill(BOOK_PEAK_SIZE),
}

function bucketOf(ts: number): number {
  return Math.floor(ts / INTERVALS_MS[intervalIdx]!) * INTERVALS_MS[intervalIdx]!
}

function nextTick(): Tick {
  price += (Math.random() - 0.5) * 0.15
  t += TICK_INTERVAL
  const size = 1 + Math.floor(Math.random() * 9)
  return { symbol: "DEMO", ts: t, price, size }
}

/**
 * Update one side's level sizes toward an exponentially-decaying target,
 * with additive noise. Each level i (0..N-1) targets `peak * exp(-decay * i)`.
 * The current value mean-reverts toward the target each tick — this gives
 * the visual impression of a book that's roughly stable in shape but
 * fluctuates in absolute size.
 */
function evolveSide(prev: number[]): void {
  for (let i = 0; i < prev.length; i++) {
    const target = BOOK_PEAK_SIZE * Math.exp(-BOOK_DECAY * i)
    const drift = (target - prev[i]!) * BOOK_MEAN_REVERSION
    const noise = (Math.random() - 0.5) * BOOK_NOISE
    prev[i] = Math.max(1, prev[i]! + drift + noise)
  }
}

function syntheticBook(mid: number): DepthLevel[] {
  evolveSide(bookState.asks)
  evolveSide(bookState.bids)
  const tickSize = 0.05
  const out: DepthLevel[] = []
  // Top of panel = highest ask price → ladder has asks above bids visually.
  for (let i = BOOK_DEPTH - 1; i >= 0; i--) {
    out.push({
      price: mid + (i + 1) * tickSize,
      size: bookState.asks[i]!,
      side: "ask",
    })
  }
  for (let i = 0; i < BOOK_DEPTH; i++) {
    out.push({
      price: mid - (i + 1) * tickSize,
      size: bookState.bids[i]!,
      side: "bid",
    })
  }
  return out
}

const tickTimer = setInterval(() => {
  if (paused) return
  const tick = nextTick()
  const bucket = bucketOf(tick.ts)

  if (bucket > currentBar) {
    volume.push(currentVolume, 200)
    currentBar = bucket
    currentVolume = 0
  }
  currentVolume += tick.size ?? 0

  candle.onTick(tick)
  depth.setLevels(syntheticBook(tick.price))
}, TICK_INTERVAL)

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

  // Briefly flash the title to confirm save without disturbing layout.
  const original = title.content
  const originalFg = title.fg
  title.content = `saved → ${path}`
  title.fg = THEMES[themeIdx]!.candle.bull
  setTimeout(() => {
    title.content = typeof original === "string" ? original : ""
    title.fg = originalFg
    refreshLabels()
  }, 1500)
}

// ─── Hotkeys ───────────────────────────────────────────────────────────────

renderer.keyInput.on("keypress", (event) => {
  switch (event.name) {
    case "q":
      clearInterval(tickTimer)
      renderer.destroy()
      process.exit(0)
      return

    case "t":
      themeIdx = (themeIdx + 1) % THEMES.length
      applyTheme()
      return

    case "i":
      intervalIdx = (intervalIdx + 1) % INTERVALS_MS.length
      candle.setBarInterval(INTERVALS_MS[intervalIdx]!)
      currentBar = bucketOf(t)
      currentVolume = 0
      refreshLabels()
      return

    case "r":
      price = 100.0
      candle.setBars([])
      volume.setData([])
      bookState.asks.fill(BOOK_PEAK_SIZE)
      bookState.bids.fill(BOOK_PEAK_SIZE)
      depthMaxOverride = null
      depth.setMaxSize(null)
      refreshLabels()
      return

    case "p":
      paused = !paused
      refreshLabels()
      return

    case "s":
      saveScreenshot()
      return
  }

  if (event.sequence === "+" || event.sequence === "=") {
    depthMaxOverride = (depthMaxOverride ?? 50) + 5
    depth.setMaxSize(depthMaxOverride)
    refreshLabels()
  } else if (event.sequence === "-" || event.sequence === "_") {
    depthMaxOverride = Math.max(5, (depthMaxOverride ?? 50) - 5)
    depth.setMaxSize(depthMaxOverride)
    refreshLabels()
  }
})
