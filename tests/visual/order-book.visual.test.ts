/**
 * Visual snapshot tests for the OrderBook composite Renderable.
 *
 * Each test fixes a small width/height and a representative L2 book so
 * the layout decisions (price column, bar column, size column, spread
 * separator) read cleanly in the snapshot text.
 */

import { test, expect, describe } from "bun:test"
import { OrderBook } from "../../src/index.ts"
import type { DepthLevel } from "../../src/index.ts"
import { renderToFrame } from "./helpers.ts"

describe("OrderBook visual", () => {
  test("symmetric book with spread separator", async () => {
    const asks: DepthLevel[] = [
      { price: 100.05, size: 4,  side: "ask" },
      { price: 100.04, size: 8,  side: "ask" },
      { price: 100.03, size: 16, side: "ask" }, // best ask
    ]
    const bids: DepthLevel[] = [
      { price: 100.02, size: 14, side: "bid" }, // best bid
      { price: 100.01, size: 10, side: "bid" },
      { price: 100.00, size: 6,  side: "bid" },
    ]
    const frame = await renderToFrame(38, 7, (ctx, root) => {
      const ob = new OrderBook(ctx, {
        width: 38, height: 7,
        asks, bids,
        maxSize: 16,
      })
      root.add(ob)
      return ob
    })
    expect(frame).toMatchSnapshot()
  })

  test("crossed book warns in the separator row", async () => {
    const asks: DepthLevel[] = [
      { price: 100.02, size: 8, side: "ask" },
      { price: 100.00, size: 12, side: "ask" },
    ]
    const bids: DepthLevel[] = [
      { price: 100.05, size: 10, side: "bid" },
      { price: 100.01, size: 6, side: "bid" },
    ]
    const frame = await renderToFrame(38, 5, (ctx, root) => {
      const ob = new OrderBook(ctx, {
        width: 38, height: 5,
        asks, bids,
        maxSize: 12,
      })
      root.add(ob)
      return ob
    })
    expect(frame).toMatchSnapshot()
  })

  test("asymmetric depth — bids dominate", async () => {
    const asks: DepthLevel[] = [
      { price: 50.20, size: 2, side: "ask" },
      { price: 50.10, size: 5, side: "ask" },
    ]
    const bids: DepthLevel[] = [
      { price: 50.05, size: 30, side: "bid" },
      { price: 50.00, size: 25, side: "bid" },
      { price: 49.95, size: 18, side: "bid" },
      { price: 49.90, size: 9,  side: "bid" },
    ]
    const frame = await renderToFrame(40, 8, (ctx, root) => {
      const ob = new OrderBook(ctx, {
        width: 40, height: 8,
        asks, bids,
      })
      root.add(ob)
      return ob
    })
    expect(frame).toMatchSnapshot()
  })

  test("spread separator off — sides meet directly", async () => {
    const asks: DepthLevel[] = [
      { price: 200.04, size: 5,  side: "ask" },
      { price: 200.02, size: 10, side: "ask" },
    ]
    const bids: DepthLevel[] = [
      { price: 199.98, size: 12, side: "bid" },
      { price: 199.96, size: 7,  side: "bid" },
    ]
    const frame = await renderToFrame(34, 4, (ctx, root) => {
      const ob = new OrderBook(ctx, {
        width: 34, height: 4,
        asks, bids,
        showSpread: false,
        maxSize: 12,
      })
      root.add(ob)
      return ob
    })
    expect(frame).toMatchSnapshot()
  })

  test("excess asks truncate to keep best ask at bottom", async () => {
    // 6 asks but only 3 visible asks rows → top three get dropped, best
    // ask (lowest) survives at the bottom of the asks section.
    const asks: DepthLevel[] = [
      { price: 100.06, size: 2,  side: "ask" }, // dropped
      { price: 100.05, size: 4,  side: "ask" }, // dropped
      { price: 100.04, size: 6,  side: "ask" }, // dropped
      { price: 100.03, size: 8,  side: "ask" }, // visible top
      { price: 100.02, size: 12, side: "ask" }, // visible mid
      { price: 100.01, size: 16, side: "ask" }, // visible bot — best ask
    ]
    const bids: DepthLevel[] = [
      { price: 100.00, size: 14, side: "bid" },
      { price: 99.99,  size: 9,  side: "bid" },
      { price: 99.98,  size: 5,  side: "bid" },
    ]
    const frame = await renderToFrame(38, 7, (ctx, root) => {
      const ob = new OrderBook(ctx, {
        width: 38, height: 7,
        asks, bids,
        maxSize: 16,
      })
      root.add(ob)
      return ob
    })
    expect(frame).toMatchSnapshot()
  })

  test("labels off — bars only", async () => {
    const asks: DepthLevel[] = [
      { price: 100.04, size: 4,  side: "ask" },
      { price: 100.03, size: 12, side: "ask" },
    ]
    const bids: DepthLevel[] = [
      { price: 100.02, size: 14, side: "bid" },
      { price: 100.01, size: 8,  side: "bid" },
    ]
    const frame = await renderToFrame(20, 5, (ctx, root) => {
      const ob = new OrderBook(ctx, {
        width: 20, height: 5,
        asks, bids,
        showPriceLabels: false,
        showSizeLabels: false,
        maxSize: 16,
      })
      root.add(ob)
      return ob
    })
    expect(frame).toMatchSnapshot()
  })

  test("cumulative depth with price grouping", async () => {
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
    const frame = await renderToFrame(38, 7, (ctx, root) => {
      const ob = new OrderBook(ctx, {
        width: 38, height: 7,
        asks, bids,
        viewMode: "cumulativeFromMid",
        priceGroup: 0.1,
        maxSize: 23,
      })
      root.add(ob)
      return ob
    })
    expect(frame).toMatchSnapshot()
  })
})
