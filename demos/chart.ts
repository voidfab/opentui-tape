/**
 * Minimal demo for the composite `Chart` Renderable.
 *
 * Where `desk.ts` shows manual composition of every sub-renderable
 * (Candle + InfoBar + YAxis + XAxis + VolumePane + PatternAnnotated +
 * DepthLadder), this file shows the "give me a chart" path: a single
 * `Chart` constructor wires the candlestick body, axes, info bar,
 * volume pane, and pattern annotation overlay together with shared
 * theme + layout.
 *
 * Hotkeys:
 *   q   quit
 *   r   reset price walk
 *   p   pause / resume the synthetic tick stream
 */

import { createCliRenderer, RGBA } from "@opentui/core"
import { Chart } from "../src/index.ts"
import type { Tick } from "../src/index.ts"

const BAR_INTERVAL = 500

const renderer = await createCliRenderer({ exitOnCtrlC: true })

const chart = new Chart(renderer.root.ctx, {
  id: "chart",
  width: "100%",
  height: "100%",
  symbol: "DEMO",
  bars: [],
  barInterval: BAR_INTERVAL,
  xAxisLocale: "en-GB",
  theme: {
    candle: {
      bull: RGBA.fromValues(0.40, 0.85, 0.55, 1),
      bear: RGBA.fromValues(0.95, 0.35, 0.40, 1),
      doji: RGBA.fromValues(0.65, 0.65, 0.65, 1),
      bg:   RGBA.fromValues(0,    0,    0,    1),
      wick: RGBA.fromValues(0.75, 0.75, 0.75, 1),
    },
  },
})
renderer.root.add(chart)

// ─── Synthetic stream ──────────────────────────────────────────────────────

const TICK_INTERVAL = 50
let price = 100.0
let t = Date.now()
let paused = false

const timer = setInterval(() => {
  if (paused) return
  price += (Math.random() - 0.5) * 0.15
  t += TICK_INTERVAL
  const tick: Tick = {
    symbol: "DEMO",
    ts: t,
    price,
    size: 1 + Math.floor(Math.random() * 9),
  }
  // One call replaces the candle + volume + info-bar + x-axis + annotation
  // wiring that desk.ts has to manage by hand. The Chart fans out the
  // tick to its children and refreshes the y-axis scale on the next frame.
  chart.onTick(tick)
}, TICK_INTERVAL)

renderer.keyInput.on("keypress", (event) => {
  switch (event.name) {
    case "q":
      clearInterval(timer)
      renderer.destroy()
      process.exit(0)
      return
    case "r":
      price = 100.0
      chart.setBars([])
      return
    case "p":
      paused = !paused
      return
  }
})
