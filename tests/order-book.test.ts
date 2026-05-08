/**
 * Unit tests for the OrderBook composite. Validates the public API on
 * the renderable (best-bid/ask/spread accessors, level mutation) without
 * driving the buffer — buffer-side rendering is exercised by the visual
 * snapshot suite in `tests/visual/order-book.visual.test.ts`.
 */

import { test, expect, describe } from "bun:test"
import { OrderBook } from "../src/index.ts"
import type { DepthLevel } from "../src/index.ts"
import { createTestRenderer } from "@opentui/core/testing"

const ASKS: DepthLevel[] = [
  { price: 100.05, size: 4,  side: "ask" },
  { price: 100.04, size: 8,  side: "ask" },
  { price: 100.03, size: 16, side: "ask" }, // best ask
]
const BIDS: DepthLevel[] = [
  { price: 100.02, size: 14, side: "bid" }, // best bid
  { price: 100.01, size: 10, side: "bid" },
  { price: 100.00, size: 6,  side: "bid" },
]

async function makeBook(opts: { asks?: DepthLevel[], bids?: DepthLevel[] } = {}) {
  const { renderer } = await createTestRenderer({ width: 40, height: 8 })
  const ctx = renderer.root.ctx
  const ob = new OrderBook(ctx, {
    width: 40, height: 8,
    asks: opts.asks ?? ASKS,
    bids: opts.bids ?? BIDS,
  })
  renderer.root.add(ob)
  return { ob, renderer }
}

describe("OrderBook accessors", () => {
  test("normalizes unsorted and invalid side levels before quoting", async () => {
    const { ob, renderer } = await makeBook({
      asks: [
        { price: 100.01, size: 0, side: "ask" },
        { price: 100.05, size: 1, side: "ask" },
        { price: 100.03, size: 2, side: "ask" },
        { price: Number.NaN, size: 5, side: "ask" },
      ],
      bids: [
        { price: 99.90, size: 4, side: "bid" },
        { price: 100.00, size: 3, side: "bid" },
        { price: 99.95, size: -1, side: "bid" },
      ],
    })
    expect(ob.getBestAsk()).toBe(100.03)
    expect(ob.getBestBid()).toBe(100.00)
    expect(ob.getSpread()).toBeCloseTo(0.03)
    renderer.destroy()
  })

  test("best ask is the lowest ask price", async () => {
    const { ob, renderer } = await makeBook()
    expect(ob.getBestAsk()).toBe(100.03)
    renderer.destroy()
  })

  test("best bid is the highest bid price", async () => {
    const { ob, renderer } = await makeBook()
    expect(ob.getBestBid()).toBe(100.02)
    renderer.destroy()
  })

  test("spread = bestAsk − bestBid", async () => {
    const { ob, renderer } = await makeBook()
    const spread = ob.getSpread()
    expect(spread).not.toBeNull()
    // Floating-point: 100.03 − 100.02 ≈ 0.01 within FP noise.
    expect(Math.abs(spread! - 0.01)).toBeLessThan(1e-9)
    expect(ob.isCrossed()).toBe(false)
    renderer.destroy()
  })

  test("crossed book is exposed through quote helpers", async () => {
    const { ob, renderer } = await makeBook({
      asks: [{ price: 100.00, size: 5, side: "ask" }],
      bids: [{ price: 100.05, size: 5, side: "bid" }],
    })
    expect(ob.getSpread()).toBeCloseTo(-0.05)
    expect(ob.isCrossed()).toBe(true)
    const quote = ob.getQuote()
    expect(quote.bestAsk).toBe(100.00)
    expect(quote.bestBid).toBe(100.05)
    expect(quote.spread).toBeCloseTo(-0.05)
    expect(quote.mid).toBe(100.025)
    expect(quote.crossed).toBe(true)
    renderer.destroy()
  })

  test("empty side returns null accessors", async () => {
    const { ob, renderer } = await makeBook({ asks: [], bids: [] })
    expect(ob.getBestAsk()).toBeNull()
    expect(ob.getBestBid()).toBeNull()
    expect(ob.getSpread()).toBeNull()
    renderer.destroy()
  })
})

describe("OrderBook mutation API", () => {
  test("setBook replaces both sides atomically", async () => {
    const { ob, renderer } = await makeBook()
    ob.setBook({
      asks: [{ price: 200, size: 1, side: "ask" }],
      bids: [{ price: 199, size: 1, side: "bid" }],
    })
    expect(ob.getBestAsk()).toBe(200)
    expect(ob.getBestBid()).toBe(199)
    renderer.destroy()
  })

  test("setAsks / setBids replace one side", async () => {
    const { ob, renderer } = await makeBook()
    ob.setAsks([{ price: 50, size: 1, side: "ask" }])
    expect(ob.getBestAsk()).toBe(50)
    expect(ob.getBestBid()).toBe(100.02)

    ob.setBids([{ price: 49, size: 1, side: "bid" }])
    expect(ob.getBestBid()).toBe(49)
    renderer.destroy()
  })
})
