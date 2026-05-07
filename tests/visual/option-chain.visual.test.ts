import { describe, expect, test } from "bun:test"
import { OptionChain, type OptionQuote } from "../../src/index.ts"
import { renderToFrame } from "./helpers.ts"

const QUOTES: OptionQuote[] = [
  { expiry: "2026-01-16", strike: 110, type: "call", iv: 0.20, openInterest: 100 },
  { expiry: "2026-02-20", strike: 110, type: "call", iv: 0.40, openInterest: 200 },
  { expiry: "2026-03-20", strike: 110, type: "call", iv: 0.60, openInterest: 800 },
  { expiry: "2026-01-16", strike: 100, type: "call", iv: 0.30, openInterest: 300 },
  { expiry: "2026-02-20", strike: 100, type: "call", iv: 0.50, openInterest: 600, delta: 0.55, gamma: 0.08, theta: -0.03, vega: 0.22 },
  { expiry: "2026-03-20", strike: 100, type: "call", iv: 0.80, openInterest: 900 },
  { expiry: "2026-01-16", strike: 90, type: "call", iv: 0.10, openInterest: 1200 },
  { expiry: "2026-02-20", strike: 90, type: "call", iv: 0.35, openInterest: 500 },
  { expiry: "2026-03-20", strike: 90, type: "call", iv: 0.70, openInterest: 700 },
]

describe("OptionChain visual", () => {
  test("renders strike labels, expiry labels, and IV surface", async () => {
    const frame = await renderToFrame(25, 5, (ctx, root) => {
      const chain = new OptionChain(ctx, {
        width: 25, height: 5,
        quotes: QUOTES,
        min: 0, max: 1,
        strikeLabelWidth: 3,
      })
      root.add(chain)
      return chain
    })
    expect(frame).toMatchSnapshot()
  })

  test("can switch to open-interest surface without labels", async () => {
    const frame = await renderToFrame(9, 3, (ctx, root) => {
      const chain = new OptionChain(ctx, {
        width: 9, height: 3,
        quotes: QUOTES,
        metric: "openInterest",
        min: 0, max: 1200,
        showExpiryLabels: false,
        showStrikeLabels: false,
      })
      root.add(chain)
      return chain
    })
    expect(frame).toMatchSnapshot()
  })

  test("setQuotes and setMetric update the rendered surface", async () => {
    const frame = await renderToFrame(9, 3, (ctx, root) => {
      const chain = new OptionChain(ctx, {
        width: 9, height: 3,
        quotes: [],
        showExpiryLabels: false,
        showStrikeLabels: false,
        min: 0, max: 1,
      })
      chain.setQuotes(QUOTES)
      chain.setMetric("iv")
      root.add(chain)
      return chain
    })
    expect(frame).toMatchSnapshot()
  })

  test("selected contract renders marker and Greeks summary", async () => {
    const frame = await renderToFrame(54, 5, (ctx, root) => {
      const chain = new OptionChain(ctx, {
        width: 54, height: 5,
        quotes: QUOTES,
        min: 0, max: 1,
        strikeLabelWidth: 3,
        optionType: "call",
        selection: { expiry: "2026-02-20", strike: 100 },
        showSelection: true,
      })
      root.add(chain)
      return chain
    })
    expect(frame).toMatchSnapshot()
  })
})
