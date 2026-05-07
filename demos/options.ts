/**
 * OptionChain demo.
 *
 * Hotkeys:
 *   q       quit
 *   m       cycle IV / OI / bid / ask / theo metric
 *   h / l   move expiry selection
 *   k / j   move strike selection
 */

import { BoxRenderable, TextRenderable, createCliRenderer, RGBA } from "@opentui/core"
import { OptionChain } from "../src/index.ts"
import type { OptionMetric, OptionQuote } from "../src/index.ts"
import { formatOptionDetail, selectedOptionQuote } from "./options-detail.ts"

const EXPIRIES = ["2026-01-16", "2026-02-20", "2026-03-20", "2026-06-19"] as const
const STRIKES = [120, 115, 110, 105, 100, 95, 90, 85, 80] as const
const METRICS: OptionMetric[] = ["iv", "openInterest", "bid", "ask", "theo"]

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
  content: "q quit · m metric · h/l expiry · k/j strike",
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
  quotes: syntheticOptionQuotes(),
  min: 0,
  max: 1,
  strikeLabelWidth: 5,
  selection: { expiry: EXPIRIES[1]!, strike: STRIKES[4]! },
  showSelection: false,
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
let expiryIdx = 1
let strikeIdx = 4
const quotes = commonChainOptions.quotes

function refresh(): void {
  const metric = METRICS[metricIdx]!
  const max = metricMax(metric)
  const selection = { expiry: EXPIRIES[expiryIdx]!, strike: STRIKES[strikeIdx]! }
  for (const chain of [callChain, putChain]) {
    chain.setMetric(metric)
    chain.setDomain(0, max)
    chain.setSelection(selection)
  }
  callDetail.content = formatOptionDetail("CALL", selectedOptionQuote(quotes, selection, "call"))
  putDetail.content = formatOptionDetail("PUT ", selectedOptionQuote(quotes, selection, "put"))
  title.content =
    `options · split calls / puts · ${metricLabel(metric)} · ${EXPIRIES[expiryIdx]} ${STRIKES[strikeIdx]}`
}

function metricMax(metric: OptionMetric): number {
  if (metric === "iv") return 1
  if (metric === "openInterest") return 2400
  return 16
}

function metricLabel(metric: OptionMetric): string {
  switch (metric) {
    case "iv": return "IV surface"
    case "openInterest": return "open interest"
    case "bid": return "bid premium"
    case "ask": return "ask premium"
    case "theo": return "theoretical premium"
  }
}

function syntheticOptionQuotes(): OptionQuote[] {
  const out: OptionQuote[] = []
  for (let expiryIdx = 0; expiryIdx < EXPIRIES.length; expiryIdx++) {
    for (let strikeIdx = 0; strikeIdx < STRIKES.length; strikeIdx++) {
      const strike = STRIKES[strikeIdx]!
      const moneyness = Math.abs(strike - 100) / 20
      const term = expiryIdx / Math.max(1, EXPIRIES.length - 1)
      const smile = 0.20 + moneyness * 0.18 + term * 0.16
      for (const type of ["call", "put"] as const) {
        const callSkew = type === "call" ? Math.max(0, strike - 100) / 100 : Math.max(0, 100 - strike) / 100
        const iv = smile + callSkew * 0.20
        const oi = Math.round(400 + (1 - Math.min(1, moneyness)) * 900 + expiryIdx * 180 + (type === "put" ? 120 : 0))
        const intrinsic = type === "call" ? Math.max(0, 100 - strike) : Math.max(0, strike - 100)
        const theo = 1.20 + intrinsic * 0.35 + smile * 8 + term * 0.90
        const spread = 0.08 + moneyness * 0.06 + term * 0.04
        out.push({
          expiry: EXPIRIES[expiryIdx]!,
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
    case "h":
      expiryIdx = Math.max(0, expiryIdx - 1)
      refresh()
      return
    case "l":
      expiryIdx = Math.min(EXPIRIES.length - 1, expiryIdx + 1)
      refresh()
      return
    case "k":
      strikeIdx = Math.max(0, strikeIdx - 1)
      refresh()
      return
    case "j":
      strikeIdx = Math.min(STRIKES.length - 1, strikeIdx + 1)
      refresh()
      return
  }
})
