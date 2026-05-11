/**
 * OptionChain demo.
 *
 * Hotkeys:
 *   q       quit
 *   m       cycle IV / OI / bid / ask / theo metric
 *   v       toggle heatmap theme
 *   [ / ]   lower / raise heatmap sensitivity
 *   h / l   move expiry selection
 *   k / j   move strike selection
 *   s       save current frame as PNG into screenshots/
 *
 * Presets:
 *   bun run d:options --metric=openInterest --theme=side --sens=2 --expiry=2026-03-20 --strike=95
 */

import { BoxRenderable, TextRenderable, createCliRenderer, RGBA } from "@opentui/core"
import { mkdirSync, writeFileSync } from "node:fs"
import { basename, join } from "node:path"
import { captureFrame, OptionChain, renderFrameToPng } from "../src/index.ts"
import type { OptionExpiry, OptionMetric, OptionQuote } from "../src/index.ts"
import { formatOptionComparison, formatOptionDetail, selectedOptionQuote } from "./options-detail.ts"
import { OptionColorLegendRenderable } from "./options-color-legend.ts"
import { moveOptionSelectionIndex } from "./options-selection.ts"
import { loadIvolQuoteSourceFile } from "./ivol-surface-demo.ts"
import {
  OPTION_HEATMAP_SENSITIVITIES,
  OPTION_HEATMAP_THEMES,
  adjustOptionMetricDomain,
  buildOptionsScreenshotManifest,
  formatOptionHeatmapSensitivity,
  formatOptionHeatmapTheme,
  formatOptionMetricLegend,
  formatOptionsScreenshotName,
  formatOptionSideMetricLegend,
  optionMetricDomain,
  optionMetricTitle,
  optionSideTheme,
  optionsScreenshotManifestPath,
  parseOptionsDemoArgs,
} from "./options-metrics.ts"

const SYNTHETIC_EXPIRIES = ["2026-01-16", "2026-02-20", "2026-03-20", "2026-06-19"] as const
const SYNTHETIC_STRIKES = [120, 115, 110, 105, 100, 95, 90, 85, 80] as const
const METRICS: OptionMetric[] = ["iv", "openInterest", "bid", "ask", "theo"]
const args = parseOptionsDemoArgs(process.argv.slice(2))
const quoteSource = args.quotesPath === null
  ? { quotes: syntheticOptionQuotes(), label: "synthetic DEMO" }
  : loadIvolQuoteSourceFile(args.quotesPath)
const quotes = quoteSource.quotes
const EXPIRIES = deriveOptionExpiries(quotes)
const STRIKES = deriveOptionStrikes(quotes)
const productLabel = quoteSource.label ?? (args.quotesPath === null ? "synthetic DEMO" : basename(args.quotesPath))

const renderer = await createCliRenderer({ exitOnCtrlC: true })
const root = renderer.root
root.flexDirection = "column"

const title = new TextRenderable(root.ctx, {
  id: "title",
  width: "100%",
  height: 1,
  content: "",
  fg: RGBA.fromValues(0.82, 0.82, 0.82, 1),
})
root.add(title)

const legend = new TextRenderable(root.ctx, {
  id: "legend",
  width: "100%",
  height: 1,
  content: "",
  fg: RGBA.fromValues(0.58, 0.62, 0.70, 1),
})
root.add(legend)

const colorLegend = new OptionColorLegendRenderable(root.ctx, {
  id: "colorLegend",
  width: "100%",
  height: 1,
  metric: "iv",
  domain: { min: 0, max: 1 },
  heatmapTheme: "surface",
  fg: RGBA.fromValues(0.62, 0.68, 0.74, 1),
})
root.add(colorLegend)

const comparison = new TextRenderable(root.ctx, {
  id: "comparison",
  width: "100%",
  height: 1,
  content: "",
  fg: RGBA.fromValues(0.72, 0.76, 0.84, 1),
})
root.add(comparison)

const pane = new BoxRenderable(root.ctx, {
  id: "pane",
  width: "100%",
  flexGrow: 1,
  flexDirection: "row",
})
root.add(pane)

const help = new TextRenderable(root.ctx, {
  id: "help",
  width: "100%",
  height: 1,
  content: "",
  fg: RGBA.fromValues(0.50, 0.50, 0.50, 1),
})
root.add(help)

const callColumn = new BoxRenderable(root.ctx, {
  id: "callColumn",
  flexDirection: "column",
  flexGrow: 1,
  height: "100%",
})
pane.add(callColumn)

const putColumn = new BoxRenderable(root.ctx, {
  id: "putColumn",
  flexDirection: "column",
  flexGrow: 1,
  height: "100%",
  marginLeft: 1,
})
pane.add(putColumn)

const callTitle = new TextRenderable(root.ctx, {
  id: "callTitle",
  width: "100%",
  height: 1,
  content: "CALLS",
  fg: RGBA.fromValues(0.42, 0.88, 0.58, 1),
})
callColumn.add(callTitle)

const putTitle = new TextRenderable(root.ctx, {
  id: "putTitle",
  width: "100%",
  height: 1,
  content: "PUTS",
  fg: RGBA.fromValues(0.96, 0.42, 0.48, 1),
})
putColumn.add(putTitle)

const commonChainOptions = {
  quotes,
  min: 0,
  max: 1,
  strikeLabelWidth: 5,
  selection: { expiry: EXPIRIES[Math.min(1, EXPIRIES.length - 1)]!, strike: STRIKES[Math.min(4, STRIKES.length - 1)]! },
  showSelection: true,
  theme: {
    bg: RGBA.fromValues(0, 0, 0, 1),
    header: RGBA.fromValues(0.66, 0.70, 0.78, 1),
    strike: RGBA.fromValues(0.58, 0.62, 0.70, 1),
    selection: RGBA.fromValues(1.00, 0.95, 0.72, 1),
  },
} as const

const callChain = new OptionChain(root.ctx, {
  id: "callChain",
  width: "100%",
  flexGrow: 1,
  ...commonChainOptions,
  optionType: "call",
  theme: { ...commonChainOptions.theme, ...optionSideTheme("call") },
})
callColumn.add(callChain)

const callDetail = new TextRenderable(root.ctx, {
  id: "callDetail",
  width: "100%",
  height: 1,
  content: "",
  fg: RGBA.fromValues(0.78, 0.88, 0.78, 1),
})
callColumn.add(callDetail)

const putChain = new OptionChain(root.ctx, {
  id: "putChain",
  width: "100%",
  flexGrow: 1,
  ...commonChainOptions,
  optionType: "put",
  theme: { ...commonChainOptions.theme, ...optionSideTheme("put") },
})
putColumn.add(putChain)

const putDetail = new TextRenderable(root.ctx, {
  id: "putDetail",
  width: "100%",
  height: 1,
  content: "",
  fg: RGBA.fromValues(0.92, 0.78, 0.80, 1),
})
putColumn.add(putDetail)

let metricIdx = 0
let sensitivityIdx = 1
let heatmapThemeIdx = 0
let expiryIdx = Math.min(1, EXPIRIES.length - 1)
let strikeIdx = Math.min(4, STRIKES.length - 1)
let lastScreenshot: string | null = null
if (args.metric !== null) metricIdx = METRICS.indexOf(args.metric)
if (args.heatmapTheme !== null) heatmapThemeIdx = OPTION_HEATMAP_THEMES.indexOf(args.heatmapTheme)
if (args.sensitivity !== null) sensitivityIdx = nearestIndex(OPTION_HEATMAP_SENSITIVITIES, args.sensitivity)
if (args.expiry !== null) {
  const parsed = parseOptionExpiryArg(args.expiry)
  const found = EXPIRIES.findIndex(expiry => optionExpiryKey(expiry) === optionExpiryKey(parsed))
  if (found !== -1) expiryIdx = found
}
if (args.strike !== null) {
  const found = STRIKES.indexOf(args.strike)
  if (found !== -1) strikeIdx = found
}

function refresh(): void {
  const metric = METRICS[metricIdx]!
  const rawDomain = optionMetricDomain(quotes, metric)
  const sensitivity = OPTION_HEATMAP_SENSITIVITIES[sensitivityIdx]!
  const heatmapTheme = OPTION_HEATMAP_THEMES[heatmapThemeIdx]!
  const domain = adjustOptionMetricDomain(rawDomain, sensitivity)
  const selection = { expiry: EXPIRIES[expiryIdx]!, strike: STRIKES[strikeIdx]! }
  for (const chain of [callChain, putChain]) {
    chain.setMetric(metric)
    chain.setDomain(domain.min, domain.max)
    chain.setSelection(selection)
  }
  callChain.setTheme(optionSideTheme("call", metric, heatmapTheme))
  putChain.setTheme(optionSideTheme("put", metric, heatmapTheme))
  const callQuote = selectedOptionQuote(quotes, selection, "call")
  const putQuote = selectedOptionQuote(quotes, selection, "put")
  callDetail.content = formatOptionDetail("CALL", callQuote, metric)
  putDetail.content = formatOptionDetail("PUT ", putQuote, metric)
  comparison.content = formatOptionComparison(callQuote, putQuote, metric)
  callTitle.content = formatOptionSideMetricLegend("call", metric, domain)
  putTitle.content = formatOptionSideMetricLegend("put", metric, domain)
  legend.content = `${formatOptionMetricLegend(metric, domain)} · ${formatOptionHeatmapTheme(heatmapTheme)} · ${formatOptionHeatmapSensitivity(sensitivity)}`
  colorLegend.setLegend(metric, domain, heatmapTheme)
  title.content =
    `options · ${productLabel} · split calls / puts · ${optionMetricTitle(metric)} · ${formatOptionHeatmapTheme(heatmapTheme)} · ${formatOptionHeatmapSensitivity(sensitivity)} · ${EXPIRIES[expiryIdx]} ${STRIKES[strikeIdx]}`
  help.content = `q quit · m metric · v theme · [] sensitivity · h/l expiry ${expiryIdx + 1}/${EXPIRIES.length} · k/j strike ${strikeIdx + 1}/${STRIKES.length} · s shot${lastScreenshot === null ? "" : ` ${lastScreenshot}`}`
}

function syntheticOptionQuotes(): OptionQuote[] {
  const out: OptionQuote[] = []
  for (let expiryIdx = 0; expiryIdx < SYNTHETIC_EXPIRIES.length; expiryIdx++) {
    for (let strikeIdx = 0; strikeIdx < SYNTHETIC_STRIKES.length; strikeIdx++) {
      const strike = SYNTHETIC_STRIKES[strikeIdx]!
      const moneyness = Math.abs(strike - 100) / 20
      const term = expiryIdx / Math.max(1, SYNTHETIC_EXPIRIES.length - 1)
      const smile = 0.20 + moneyness * 0.18 + term * 0.16
      for (const type of ["call", "put"] as const) {
        const callSkew = type === "call" ? Math.max(0, strike - 100) / 100 : Math.max(0, 100 - strike) / 100
        const iv = smile + callSkew * 0.20
        const oi = Math.round(400 + (1 - Math.min(1, moneyness)) * 900 + expiryIdx * 180 + (type === "put" ? 120 : 0))
        const intrinsic = type === "call" ? Math.max(0, 100 - strike) : Math.max(0, strike - 100)
        const theo = 1.20 + intrinsic * 0.35 + smile * 8 + term * 0.90
        const spread = 0.08 + moneyness * 0.06 + term * 0.04
        out.push({
          expiry: SYNTHETIC_EXPIRIES[expiryIdx]!,
          strike,
          type,
          iv,
          openInterest: oi,
          bid: Math.max(0.01, theo - spread / 2),
          ask: theo + spread / 2,
          theo,
          delta: type === "call" ? 0.50 + (100 - strike) / 80 : -0.50 + (100 - strike) / 80,
          gamma: 0.04 + (1 - Math.min(1, moneyness)) * 0.05,
          theta: -0.01 - term * 0.04 - moneyness * 0.01,
          vega: 0.12 + term * 0.18 + (1 - Math.min(1, moneyness)) * 0.10,
        })
      }
    }
  }
  return out
}

refresh()

renderer.keyInput.on("keypress", (event) => {
  switch (event.name) {
    case "q":
      renderer.destroy()
      process.exit(0)
      return
    case "m":
      metricIdx = (metricIdx + 1) % METRICS.length
      refresh()
      return
    case "v":
      heatmapThemeIdx = (heatmapThemeIdx + 1) % OPTION_HEATMAP_THEMES.length
      refresh()
      return
    case "[":
      sensitivityIdx = Math.max(0, sensitivityIdx - 1)
      refresh()
      return
    case "]":
      sensitivityIdx = Math.min(OPTION_HEATMAP_SENSITIVITIES.length - 1, sensitivityIdx + 1)
      refresh()
      return
    case "h":
      expiryIdx = moveOptionSelectionIndex(expiryIdx, -1, EXPIRIES.length)
      refresh()
      return
    case "l":
      expiryIdx = moveOptionSelectionIndex(expiryIdx, 1, EXPIRIES.length)
      refresh()
      return
    case "k":
      strikeIdx = moveOptionSelectionIndex(strikeIdx, -1, STRIKES.length)
      refresh()
      return
    case "j":
      strikeIdx = moveOptionSelectionIndex(strikeIdx, 1, STRIKES.length)
      refresh()
      return
    case "s":
      saveScreenshot()
      refresh()
      return
  }
})

function saveScreenshot(): void {
  const metric = METRICS[metricIdx]!
  const heatmapTheme = OPTION_HEATMAP_THEMES[heatmapThemeIdx]!
  const sensitivity = OPTION_HEATMAP_SENSITIVITIES[sensitivityIdx]!
  const dir = process.env["TAPE_SCREENSHOT_DIR"] ?? "screenshots"
  mkdirSync(dir, { recursive: true })
  const createdAt = new Date().toISOString()
  const filename = formatOptionsScreenshotName(metric, heatmapTheme, createdAt)
  const path = join(dir, filename)
  const frame = captureFrame(renderer.currentRenderBuffer)
  const png = renderFrameToPng(frame, { cellWidth: 8, cellHeight: 16 })
  writeFileSync(path, png)
  writeFileSync(optionsScreenshotManifestPath(path), `${JSON.stringify(buildOptionsScreenshotManifest({
    createdAt,
    pngPath: path,
    metric,
    heatmapTheme,
    sensitivity,
    expiry: String(EXPIRIES[expiryIdx]!),
    strike: STRIKES[strikeIdx]!,
  }), null, 2)}\n`)
  lastScreenshot = filename
}

function deriveOptionExpiries(quotes: ReadonlyArray<OptionQuote>): OptionExpiry[] {
  const out: OptionExpiry[] = []
  const seen = new Set<string>()
  for (const quote of quotes) {
    const key = optionExpiryKey(quote.expiry)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(quote.expiry)
  }
  return out.sort(compareOptionExpiries)
}

function deriveOptionStrikes(quotes: ReadonlyArray<OptionQuote>): number[] {
  return Array.from(new Set(quotes.map(quote => quote.strike).filter(Number.isFinite)))
    .sort((a, b) => b - a)
}

function parseOptionExpiryArg(value: string): OptionExpiry {
  const n = Number(value)
  return Number.isFinite(n) ? n : value
}

function optionExpiryKey(expiry: OptionExpiry): string {
  return `${typeof expiry}:${expiry}`
}

function compareOptionExpiries(a: OptionExpiry, b: OptionExpiry): number {
  if (typeof a === "number" && typeof b === "number") return a - b
  return String(a).localeCompare(String(b))
}

function nearestIndex(values: readonly number[], target: number): number {
  let best = 0
  let bestDistance = Infinity
  for (let i = 0; i < values.length; i++) {
    const distance = Math.abs(values[i]! - target)
    if (distance < bestDistance) {
      best = i
      bestDistance = distance
    }
  }
  return best
}
