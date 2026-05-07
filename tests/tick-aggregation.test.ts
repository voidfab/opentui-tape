import { describe, expect, test } from "bun:test"
import { aggregateTicksToBars } from "../src/index.ts"
import type { Tick } from "../src/index.ts"

describe("aggregateTicksToBars", () => {
  test("aggregates open/high/low/close/volume by interval bucket", () => {
    const ticks: Tick[] = [
      { symbol: "T", ts: 0, price: 100, size: 2 },
      { symbol: "T", ts: 100, price: 101, size: 3 },
      { symbol: "T", ts: 200, price: 99, size: 4 },
      { symbol: "T", ts: 500, price: 102, size: 5 },
    ]

    expect(aggregateTicksToBars(ticks, { barIntervalMs: 500 })).toEqual([
      { ts: 0, open: 100, high: 101, low: 99, close: 99, volume: 9 },
      { ts: 500, open: 102, high: 102, low: 102, close: 102, volume: 5 },
    ])
  })

  test("changing interval fully rebuilds the bar shape", () => {
    const ticks: Tick[] = [
      { symbol: "T", ts: 0, price: 100 },
      { symbol: "T", ts: 250, price: 101 },
      { symbol: "T", ts: 500, price: 102 },
      { symbol: "T", ts: 750, price: 99 },
    ]

    expect(aggregateTicksToBars(ticks, { barIntervalMs: 250 }).map(bar => bar.ts))
      .toEqual([0, 250, 500, 750])
    expect(aggregateTicksToBars(ticks, { barIntervalMs: 1000 })).toEqual([
      { ts: 0, open: 100, high: 102, low: 99, close: 99 },
    ])
  })

  test("sorts buckets while preserving close order inside each bucket", () => {
    const ticks: Tick[] = [
      { symbol: "T", ts: 1000, price: 110 },
      { symbol: "T", ts: 0, price: 100 },
      { symbol: "T", ts: 100, price: 101 },
    ]

    expect(aggregateTicksToBars(ticks, { barIntervalMs: 500 })).toEqual([
      { ts: 0, open: 100, high: 101, low: 100, close: 101 },
      { ts: 1000, open: 110, high: 110, low: 110, close: 110 },
    ])
  })

  test("ignores invalid prices and invalid intervals", () => {
    expect(aggregateTicksToBars([
      { symbol: "T", ts: 0, price: Number.NaN },
      { symbol: "T", ts: 1, price: 100 },
    ], { barIntervalMs: 0 })).toEqual([])
    expect(aggregateTicksToBars([
      { symbol: "T", ts: 0, price: Number.NaN },
      { symbol: "T", ts: 1, price: 100 },
    ], { barIntervalMs: 10 })).toEqual([
      { ts: 0, open: 100, high: 100, low: 100, close: 100 },
    ])
  })
})
