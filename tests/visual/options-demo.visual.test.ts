import { describe, expect, test } from "bun:test"
import { BoxRenderable, TextRenderable, RGBA } from "@opentui/core"
import { OptionChain, type OptionMetric, type OptionQuote } from "../../src/index.ts"
import { OptionColorLegendRenderable } from "../../demos/options-color-legend.ts"
import { formatOptionComparison, formatOptionDetail, selectedOptionQuote } from "../../demos/options-detail.ts"
import {
  adjustOptionMetricDomain,
  formatOptionHeatmapSensitivity,
  formatOptionHeatmapTheme,
  formatOptionMetricLegend,
  formatOptionSideMetricLegend,
  optionMetricDomain,
  optionMetricTitle,
  optionSideTheme,
} from "../../demos/options-metrics.ts"
import { renderToFrame } from "./helpers.ts"

const EXPIRIES = ["2026-01-16", "2026-02-20", "2026-03-20", "2026-06-19"] as const
const STRIKES = [120, 115, 110, 105, 100, 95, 90, 85, 80] as const

describe("options demo visual", () => {
  test("split calls/puts composition stays reviewable", async () => {
    const metric: OptionMetric = "openInterest"
    const sensitivity = 2
    const heatmapTheme = "side"
    const selection = { expiry: "2026-03-20", strike: 95 }
    const quotes = syntheticOptionQuotes()
    const rawDomain = optionMetricDomain(quotes, metric)
    const domain = adjustOptionMetricDomain(rawDomain, sensitivity)
    const callQuote = selectedOptionQuote(quotes, selection, "call")
    const putQuote = selectedOptionQuote(quotes, selection, "put")

    const frame = await renderToFrame(118, 24, (ctx, root) => {
      root.flexDirection = "column"

      root.add(new TextRenderable(ctx, {
        width: "100%",
        height: 1,
        content: `options · split calls / puts · ${optionMetricTitle(metric)} · ${formatOptionHeatmapTheme(heatmapTheme)} · ${formatOptionHeatmapSensitivity(sensitivity)} · ${selection.expiry} ${selection.strike}`,
        fg: RGBA.fromValues(0.82, 0.82, 0.82, 1),
      }))
      root.add(new TextRenderable(ctx, {
        width: "100%",
        height: 1,
        content: `${formatOptionMetricLegend(metric, domain)} · ${formatOptionHeatmapTheme(heatmapTheme)} · ${formatOptionHeatmapSensitivity(sensitivity)}`,
        fg: RGBA.fromValues(0.58, 0.62, 0.70, 1),
      }))
      root.add(new OptionColorLegendRenderable(ctx, {
        width: "100%",
        height: 1,
        metric,
        domain,
        heatmapTheme,
        fg: RGBA.fromValues(0.62, 0.68, 0.74, 1),
      }))
      root.add(new TextRenderable(ctx, {
        width: "100%",
        height: 1,
        content: formatOptionComparison(callQuote, putQuote, metric),
        fg: RGBA.fromValues(0.72, 0.76, 0.84, 1),
      }))

      const pane = new BoxRenderable(ctx, {
        width: "100%",
        flexGrow: 1,
        flexDirection: "row",
      })
      root.add(pane)
      pane.add(splitPane(ctx, "call", quotes, metric, domain, selection, heatmapTheme))
      pane.add(splitPane(ctx, "put", quotes, metric, domain, selection, heatmapTheme))

      root.add(new TextRenderable(ctx, {
        width: "100%",
        height: 1,
        content: "q quit · m metric · v theme · [] sensitivity · h/l expiry · k/j strike · s shot",
        fg: RGBA.fromValues(0.50, 0.50, 0.50, 1),
      }))
      return pane
    })

    expect(frame).toContain("options · split calls / puts")
    expect(frame).toContain("CALL")
    expect(frame).toContain("PUT")
    expect(frame).toContain("PAIR")
    expect(frame).toMatchSnapshot()
  })
})

function splitPane(
  ctx: import("@opentui/core").RenderContext,
  side: "call" | "put",
  quotes: OptionQuote[],
  metric: OptionMetric,
  domain: { min: number, max: number },
  selection: { expiry: string, strike: number },
  heatmapTheme: "surface" | "side",
): BoxRenderable {
  const col = new BoxRenderable(ctx, {
    flexDirection: "column",
    flexGrow: 1,
    height: "100%",
    ...(side === "put" ? { marginLeft: 1 } : {}),
  })
  col.add(new TextRenderable(ctx, {
    width: "100%",
    height: 1,
    content: formatOptionSideMetricLegend(side, metric, domain),
    fg: side === "call"
      ? RGBA.fromValues(0.42, 0.88, 0.58, 1)
      : RGBA.fromValues(0.96, 0.42, 0.48, 1),
  }))
  col.add(new OptionChain(ctx, {
    width: "100%",
    flexGrow: 1,
    quotes,
    optionType: side,
    metric,
    min: domain.min,
    max: domain.max,
    strikeLabelWidth: 5,
    selection,
    showSelection: true,
    theme: {
      bg: RGBA.fromValues(0, 0, 0, 1),
      header: RGBA.fromValues(0.66, 0.70, 0.78, 1),
      strike: RGBA.fromValues(0.58, 0.62, 0.70, 1),
      selection: RGBA.fromValues(1.00, 0.95, 0.72, 1),
      ...optionSideTheme(side, metric, heatmapTheme),
    },
  }))
  col.add(new TextRenderable(ctx, {
    width: "100%",
    height: 1,
    content: formatOptionDetail(side === "call" ? "CALL" : "PUT ", selectedOptionQuote(quotes, selection, side), metric),
    fg: side === "call"
      ? RGBA.fromValues(0.78, 0.88, 0.78, 1)
      : RGBA.fromValues(0.92, 0.78, 0.80, 1),
  }))
  return col
}

function syntheticOptionQuotes(): OptionQuote[] {
  const out: OptionQuote[] = []
  for (let expiryIdx = 0; expiryIdx < EXPIRIES.length; expiryIdx++) {
    for (const strike of STRIKES) {
      const moneyness = Math.abs(strike - 100) / 20
      const term = expiryIdx / Math.max(1, EXPIRIES.length - 1)
      const smile = 0.20 + moneyness * 0.18 + term * 0.16
      for (const type of ["call", "put"] as const) {
        const sideSkew = type === "call" ? Math.max(0, strike - 100) / 100 : Math.max(0, 100 - strike) / 100
        const iv = smile + sideSkew * 0.20
        const openInterest = Math.round(400 + (1 - Math.min(1, moneyness)) * 900 + expiryIdx * 180 + (type === "put" ? 120 : 0))
        const intrinsic = type === "call" ? Math.max(0, 100 - strike) : Math.max(0, strike - 100)
        const theo = 1.20 + intrinsic * 0.35 + smile * 8 + term * 0.90
        const spread = 0.08 + moneyness * 0.06 + term * 0.04
        out.push({
          expiry: EXPIRIES[expiryIdx]!,
          strike,
          type,
          iv,
          openInterest,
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
