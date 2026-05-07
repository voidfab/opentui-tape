import { test, expect, describe } from "bun:test"
import { InfoBar, summarizeBars } from "../../src/renderables/InfoBar.ts"
import type { OHLC } from "../../src/types.ts"
import { renderToFrame } from "./helpers.ts"

const SAMPLE_BULL: OHLC[] = [
  { ts: 0, open: 100.00, high: 101.10, low:  99.50, close: 100.50, volume: 12_000 },
  { ts: 1, open: 100.50, high: 102.30, low: 100.30, close: 101.80, volume: 18_500 },
  { ts: 2, open: 101.80, high: 103.05, low: 101.20, close: 102.55, volume: 24_300 },
]

const SAMPLE_BEAR: OHLC[] = [
  { ts: 0, open: 102.55, high: 102.55, low: 100.10, close: 100.40, volume: 32_000 },
  { ts: 1, open: 100.40, high: 100.80, low:  98.90, close:  99.20, volume: 41_500 },
  { ts: 2, open:  99.20, high:  99.50, low:  97.05, close:  97.30, volume: 56_200 },
]

const SAMPLE_FLAT: OHLC[] = [
  { ts: 0, open: 100.00, high: 100.50, low:  99.50, close: 100.20 },
  { ts: 1, open: 100.20, high: 100.40, low:  99.80, close: 100.00 },
]

describe("InfoBar — silhouette", () => {
  test("bullish series shows up arrow and positive change", async () => {
    const frame = await renderToFrame(80, 1, (ctx, root) => {
      const bar = new InfoBar(ctx, {
        width: 80,
        height: 1,
        symbol: "AAPL",
        bars: SAMPLE_BULL,
      })
      root.add(bar)
      return bar
    })
    expect(frame).toMatchSnapshot()
  })

  test("bearish series shows down arrow and negative change", async () => {
    const frame = await renderToFrame(80, 1, (ctx, root) => {
      const bar = new InfoBar(ctx, {
        width: 80,
        height: 1,
        symbol: "TSLA",
        bars: SAMPLE_BEAR,
      })
      root.add(bar)
      return bar
    })
    expect(frame).toMatchSnapshot()
  })

  test("flat bars with no volume omit the volume field", async () => {
    const frame = await renderToFrame(80, 1, (ctx, root) => {
      const bar = new InfoBar(ctx, {
        width: 80,
        height: 1,
        symbol: "BTC",
        bars: SAMPLE_FLAT,
      })
      root.add(bar)
      return bar
    })
    expect(frame).toMatchSnapshot()
  })

  test("narrow rect truncates from the right", async () => {
    const frame = await renderToFrame(28, 1, (ctx, root) => {
      const bar = new InfoBar(ctx, {
        width: 28,
        height: 1,
        symbol: "ETH",
        bars: SAMPLE_BULL,
      })
      root.add(bar)
      return bar
    })
    expect(frame).toMatchSnapshot()
  })

  test("explicit summary takes precedence over bars", async () => {
    const summary = summarizeBars("BTCUSD", SAMPLE_BEAR)
    const frame = await renderToFrame(80, 1, (ctx, root) => {
      const bar = new InfoBar(ctx, {
        width: 80,
        height: 1,
        symbol: "ignored-by-summary",
        bars: [],
        summary,
      })
      root.add(bar)
      return bar
    })
    expect(frame).toMatchSnapshot()
  })
})

describe("summarizeBars — invariants", () => {
  test("empty bars yield NaN summary fields", () => {
    const s = summarizeBars("X", [])
    expect(Number.isNaN(s.last)).toBe(true)
    expect(Number.isNaN(s.high)).toBe(true)
    expect(Number.isNaN(s.low)).toBe(true)
    expect(Number.isNaN(s.change)).toBe(true)
  })

  test("change is last.close - first.open", () => {
    const s = summarizeBars("X", SAMPLE_BULL)
    expect(s.change).toBeCloseTo(102.55 - 100.00, 5)
    expect(s.changePct).toBeCloseTo(((102.55 - 100.00) / 100.00) * 100, 5)
  })

  test("high/low aggregate across the series", () => {
    const s = summarizeBars("X", SAMPLE_BEAR)
    expect(s.high).toBeCloseTo(102.55, 5)
    expect(s.low).toBeCloseTo(97.05, 5)
  })

  test("volume sums when present, NaN when no bar carries it", () => {
    expect(summarizeBars("X", SAMPLE_BULL).volume).toBeCloseTo(54_800, 1)
    expect(Number.isNaN(summarizeBars("X", SAMPLE_FLAT).volume)).toBe(true)
  })
})
