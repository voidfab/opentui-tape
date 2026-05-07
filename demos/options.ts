/**
 * OptionChain demo.
 *
 * Hotkeys:
 *   q       quit
 *   m       toggle IV / OI metric
 *   t       cycle all / calls / puts
 *   h / l   move expiry selection
 *   k / j   move strike selection
 */

import { BoxRenderable, TextRenderable, createCliRenderer, RGBA } from "@opentui/core"
import { OptionChain } from "../src/index.ts"
import type { OptionMetric, OptionQuote, OptionType } from "../src/index.ts"

const EXPIRIES = ["2026-01-16", "2026-02-20", "2026-03-20", "2026-06-19"] as const
const STRIKES = [120, 115, 110, 105, 100, 95, 90, 85, 80] as const
const TYPE_MODES = [null, "call", "put"] as const satisfies ReadonlyArray<OptionType | null>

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
})
root.add(pane)

const help = new TextRenderable(root.ctx, {
  id: "help",
  width: "100%",
  height: 1,
  content: "q quit · m metric · t type · h/l expiry · k/j strike",
  fg: RGBA.fromValues(0.50, 0.50, 0.50, 1),
})
root.add(help)

const chain = new OptionChain(root.ctx, {
  id: "chain",
  width: "100%",
  height: "100%",
  quotes: syntheticOptionQuotes(),
  min: 0,
  max: 1,
  strikeLabelWidth: 5,
  selection: { expiry: EXPIRIES[1]!, strike: STRIKES[4]! },
  showSelection: true,
  theme: {
    bg: RGBA.fromValues(0, 0, 0, 1),
    header: RGBA.fromValues(0.66, 0.70, 0.78, 1),
    strike: RGBA.fromValues(0.58, 0.62, 0.70, 1),
    selection: RGBA.fromValues(1.00, 0.95, 0.72, 1),
  },
})
pane.add(chain)

let metric: OptionMetric = "iv"
let typeIdx = 0
let expiryIdx = 1
let strikeIdx = 4

function refresh(): void {
  const typeMode = TYPE_MODES[typeIdx]!
  chain.setMetric(metric)
  chain.setOptionType(typeMode)
  chain.setDomain(metric === "iv" ? 0 : 0, metric === "iv" ? 1 : 2400)
  chain.setSelection({ expiry: EXPIRIES[expiryIdx]!, strike: STRIKES[strikeIdx]! })
  title.content =
    `options · ${metric === "iv" ? "IV surface" : "open interest"} · ${typeMode ?? "calls+puts"} · ${EXPIRIES[expiryIdx]} ${STRIKES[strikeIdx]}`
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
        out.push({
          expiry: EXPIRIES[expiryIdx]!,
          strike,
          type,
          iv,
          openInterest: oi,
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
      metric = metric === "iv" ? "openInterest" : "iv"
      refresh()
      return
    case "t":
      typeIdx = (typeIdx + 1) % TYPE_MODES.length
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
