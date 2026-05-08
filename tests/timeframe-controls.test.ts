import { describe, expect, test } from "bun:test"
import { formatRebuildWindow, parseRebuildTickLimit, rebuildDemoTimeframe } from "../demos/timeframe-controls.ts"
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
