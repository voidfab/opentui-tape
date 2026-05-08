import { describe, expect, test } from "bun:test"
import {
  aggregateTicksToRangeBars,
  heikinAshiBars,
  lineBars,
  type OHLC,
  type Tick,
} from "../src/index.ts"

const BARS: OHLC[] = [
  { ts: 0, open: 100, high: 110, low: 95, close: 105, volume: 10 },
  { ts: 60_000, open: 106, high: 112, low: 101, close: 102, volume: 8 },
  { ts: 120_000, open: 101, high: 108, low: 99, close: 107 },
]

describe("heikinAshiBars", () => {
  test("derives Heikin-Ashi OHLC while preserving timestamps and volume", () => {
    expect(heikinAshiBars(BARS)).toEqual([
      { ts: 0, open: 102.5, high: 110, low: 95, close: 102.5, volume: 10 },
      { ts: 60_000, open: 102.5, high: 112, low: 101, close: 105.25, volume: 8 },
      { ts: 120_000, open: 103.875, high: 108, low: 99, close: 103.75 },
    ])
  })

  test("skips non-finite source bars", () => {
    expect(heikinAshiBars([
      { ts: 0, open: 1, high: 1, low: 1, close: 1 },
      { ts: 1, open: Number.NaN, high: 1, low: 1, close: 1 },
    ])).toEqual([{ ts: 0, open: 1, high: 1, low: 1, close: 1 }])
  })
})

describe("lineBars", () => {
  test("collapses bars to close by default", () => {
    expect(lineBars(BARS).map(bar => [bar.open, bar.high, bar.low, bar.close])).toEqual([
      [105, 105, 105, 105],
      [102, 102, 102, 102],
      [107, 107, 107, 107],
    ])
  })

  test("can collapse to hl2, hlc3, or ohlc4", () => {
    expect(lineBars([BARS[0]!], { value: "hl2" })[0]!.close).toBe(102.5)
    expect(lineBars([BARS[0]!], { value: "hlc3" })[0]!.close).toBeCloseTo(103.3333333333)
    expect(lineBars([BARS[0]!], { value: "ohlc4" })[0]!.close).toBe(102.5)
  })
})

describe("aggregateTicksToRangeBars", () => {
  test("closes a bar when its high-low span reaches the configured range", () => {
    const ticks: Tick[] = [
      { symbol: "T", ts: 0, price: 100, size: 1 },
      { symbol: "T", ts: 1, price: 101, size: 2 },
      { symbol: "T", ts: 2, price: 103, size: 3 },
      { symbol: "T", ts: 3, price: 104, size: 4 },
      { symbol: "T", ts: 4, price: 102, size: 5 },
    ]

    expect(aggregateTicksToRangeBars(ticks, { rangeSize: 3 })).toEqual([
      { ts: 0, open: 100, high: 103, low: 100, close: 103, volume: 6 },
      { ts: 3, open: 104, high: 104, low: 102, close: 102, volume: 9 },
    ])
  })

  test("can omit the still-forming partial range bar", () => {
    const ticks: Tick[] = [
      { symbol: "T", ts: 0, price: 100 },
      { symbol: "T", ts: 1, price: 101 },
    ]

    expect(aggregateTicksToRangeBars(ticks, { rangeSize: 3, includePartial: false })).toEqual([])
  })

  test("ignores invalid prices and invalid range sizes", () => {
    expect(aggregateTicksToRangeBars([
      { symbol: "T", ts: 0, price: Number.NaN },
      { symbol: "T", ts: 1, price: 100 },
    ], { rangeSize: 0 })).toEqual([])
    expect(aggregateTicksToRangeBars([
      { symbol: "T", ts: 0, price: Number.NaN },
      { symbol: "T", ts: 1, price: 100 },
    ], { rangeSize: 3 })).toEqual([
      { ts: 1, open: 100, high: 100, low: 100, close: 100 },
    ])
  })
})
