import { describe, expect, test } from "bun:test"
import { transformDepthLevels, type DepthLevel } from "../src/index.ts"

describe("transformDepthLevels", () => {
  test("level mode preserves finite levels in display order", () => {
    const levels: DepthLevel[] = [
      { price: 100.2, size: 4, side: "ask" },
      { price: 100.1, size: 2, side: "ask" },
      { price: 100.0, size: 0, side: "ask" },
      { price: Number.NaN, size: 5, side: "ask" },
    ]

    expect(transformDepthLevels(levels)).toEqual([
      { price: 100.2, size: 4, side: "ask" },
      { price: 100.1, size: 2, side: "ask" },
    ])
  })

  test("groups asks upward and bids downward without improving the quote", () => {
    const asks: DepthLevel[] = [
      { price: 100.24, size: 6, side: "ask" },
      { price: 100.21, size: 4, side: "ask" },
      { price: 100.11, size: 3, side: "ask" },
      { price: 100.10, size: 2, side: "ask" },
    ]
    const bids: DepthLevel[] = [
      { price: 99.99, size: 5, side: "bid" },
      { price: 99.91, size: 7, side: "bid" },
      { price: 99.89, size: 11, side: "bid" },
    ]

    expect(transformDepthLevels(asks, { priceGroup: 0.1 })).toEqual([
      { price: 100.3, size: 10, side: "ask" },
      { price: 100.2, size: 3, side: "ask" },
      { price: 100.1, size: 2, side: "ask" },
    ])
    expect(transformDepthLevels(bids, { priceGroup: 0.1 })).toEqual([
      { price: 99.9, size: 12, side: "bid" },
      { price: 99.8, size: 11, side: "bid" },
    ])
  })

  test("cumulativeFromMid accumulates asks away from best ask", () => {
    const asks: DepthLevel[] = [
      { price: 100.3, size: 30, side: "ask" },
      { price: 100.2, size: 20, side: "ask" },
      { price: 100.1, size: 10, side: "ask" },
    ]

    expect(transformDepthLevels(asks, { mode: "cumulativeFromMid" })).toEqual([
      { price: 100.3, size: 60, side: "ask" },
      { price: 100.2, size: 30, side: "ask" },
      { price: 100.1, size: 10, side: "ask" },
    ])
  })

  test("cumulativeFromMid accumulates bids away from best bid", () => {
    const bids: DepthLevel[] = [
      { price: 99.9, size: 10, side: "bid" },
      { price: 99.8, size: 20, side: "bid" },
      { price: 99.7, size: 30, side: "bid" },
    ]

    expect(transformDepthLevels(bids, { mode: "cumulativeFromMid" })).toEqual([
      { price: 99.9, size: 10, side: "bid" },
      { price: 99.8, size: 30, side: "bid" },
      { price: 99.7, size: 60, side: "bid" },
    ])
  })

  test("groups before cumulative aggregation", () => {
    const bids: DepthLevel[] = [
      { price: 99.99, size: 5, side: "bid" },
      { price: 99.91, size: 7, side: "bid" },
      { price: 99.89, size: 11, side: "bid" },
    ]

    expect(transformDepthLevels(bids, {
      mode: "cumulativeFromMid",
      priceGroup: 0.1,
    })).toEqual([
      { price: 99.9, size: 12, side: "bid" },
      { price: 99.8, size: 23, side: "bid" },
    ])
  })
})
