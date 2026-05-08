import { describe, expect, test } from "bun:test"
import {
  buildDemoBars,
  candleStyleForDemoChartMode,
  formatDemoChartMode,
  formatRebuildWindow,
  isLineDemoChartMode,
  parseRebuildTickLimit,
  rebuildDemoTimeframe,
} from "../demos/timeframe-controls.ts"
import type { Tick } from "../src/index.ts"

describe("demo timeframe controls", () => {
  test("rebuilds the full candle shape for a new interval", () => {
    const ticks: Tick[] = [
      { symbol: "T", ts: 0, price: 100 },
      { symbol: "T", ts: 250, price: 101 },
      { symbol: "T", ts: 500, price: 102 },
      { symbol: "T", ts: 750, price: 99 },
    ]

    expect(rebuildDemoTimeframe(ticks, 250, 0).bars.map(bar => bar.ts))
      .toEqual([0, 250, 500, 750])
    expect(rebuildDemoTimeframe(ticks, 1000, 0)).toMatchObject({
      bars: [{ ts: 0, open: 100, high: 102, low: 99, close: 99 }],
      finalizedBars: [],
      currentBar: 0,
      lastPrice: 99,
    })
  })

  test("uses fallback timestamp and clears price when no ticks have played", () => {
    expect(rebuildDemoTimeframe([], 500, 1250)).toEqual({
      bars: [],
      finalizedBars: [],
      currentBar: 1000,
      lastPrice: null,
    })
  })

  test("builds transformed demo candle modes from the same tick window", () => {
    const ticks: Tick[] = [
      { symbol: "T", ts: 0, price: 100 },
      { symbol: "T", ts: 250, price: 104 },
      { symbol: "T", ts: 500, price: 102 },
      { symbol: "T", ts: 750, price: 106 },
    ]

    expect(buildDemoBars(ticks, 1000, { mode: "candles" })).toEqual([
      { ts: 0, open: 100, high: 106, low: 100, close: 106 },
    ])
    expect(buildDemoBars(ticks, 1000, { mode: "box" })).toEqual([
      { ts: 0, open: 100, high: 106, low: 100, close: 106 },
    ])
    expect(buildDemoBars(ticks, 1000, { mode: "ohlc" })).toEqual([
      { ts: 0, open: 100, high: 106, low: 100, close: 106 },
    ])
    expect(buildDemoBars(ticks, 1000, { mode: "heikin-ashi" })).toEqual([
      { ts: 0, open: 103, high: 106, low: 100, close: 103 },
    ])
    expect(buildDemoBars(ticks, 1000, { mode: "line" })).toEqual([
      { ts: 0, open: 106, high: 106, low: 106, close: 106 },
    ])
    expect(buildDemoBars(ticks, 1000, { mode: "range", rangeSize: 4 })).toEqual([
      { ts: 0, open: 100, high: 104, low: 100, close: 104 },
      { ts: 500, open: 102, high: 106, low: 102, close: 106 },
    ])
  })

  test("formats demo chart mode badges", () => {
    expect(formatDemoChartMode("candles")).toBe("candles")
    expect(formatDemoChartMode("box")).toBe("box")
    expect(formatDemoChartMode("ohlc")).toBe("OHLC")
    expect(formatDemoChartMode("heikin-ashi")).toBe("HA")
    expect(formatDemoChartMode("line")).toBe("line")
    expect(formatDemoChartMode("range", 0.5)).toBe("range=0.5")
  })

  test("maps demo chart modes to render styles", () => {
    expect(candleStyleForDemoChartMode("candles")).toBe("block")
    expect(candleStyleForDemoChartMode("box")).toBe("box")
    expect(candleStyleForDemoChartMode("ohlc")).toBe("bar")
    expect(candleStyleForDemoChartMode("range")).toBe("bar")
    expect(candleStyleForDemoChartMode("heikin-ashi")).toBe("block")
    expect(isLineDemoChartMode("line")).toBe(true)
    expect(isLineDemoChartMode("box")).toBe(false)
  })

  test("formats bounded and unbounded rebuild windows for demo labels", () => {
    expect(formatRebuildWindow(37, 20_000)).toBe("37/20000")
    expect(formatRebuildWindow(37, null)).toBe("37/all")
    expect(formatRebuildWindow(-1, -5)).toBe("0/0")
  })

  test("parses the live rebuild tick limit from env-style values", () => {
    expect(parseRebuildTickLimit(undefined, 20_000)).toBe(20_000)
    expect(parseRebuildTickLimit("5000", 20_000)).toBe(5000)
    expect(parseRebuildTickLimit("5000.9", 20_000)).toBe(5000)
    expect(parseRebuildTickLimit("all", 20_000)).toBeNull()
    expect(parseRebuildTickLimit("unbounded", 20_000)).toBeNull()
    expect(parseRebuildTickLimit("0", 20_000)).toBe(20_000)
    expect(parseRebuildTickLimit("nope", 20_000)).toBe(20_000)
    expect(parseRebuildTickLimit("", 0)).toBe(1)
  })
})
