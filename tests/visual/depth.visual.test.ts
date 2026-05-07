import { test, expect, describe } from "bun:test"
import { DepthLadder } from "../../src/index.ts"
import type { DepthLevel } from "../../src/index.ts"
import { renderToFrame } from "./helpers.ts"

describe("DepthLadder visual", () => {
  test("split book — asks above, bids below", async () => {
    const levels: DepthLevel[] = [
      { price: 100.05, size: 12, side: "ask" },
      { price: 100.04, size: 8,  side: "ask" },
      { price: 100.03, size: 4,  side: "ask" },
      { price: 100.02, size: 6,  side: "bid" },
      { price: 100.01, size: 10, side: "bid" },
      { price: 100.00, size: 14, side: "bid" },
    ]
    const frame = await renderToFrame(20, 6, (ctx, root) => {
      const d = new DepthLadder(ctx, {
        width: 20, height: 6,
        levels,
        maxSize: 14,
      })
      root.add(d)
      return d
    })
    expect(frame).toMatchSnapshot()
  })

  test("fractional bar lengths produce eighth-block edges", async () => {
    const levels: DepthLevel[] = [
      { price: 100, size: 1.0,  side: "bid" },
      { price: 99,  size: 2.5,  side: "bid" },
      { price: 98,  size: 5.0,  side: "bid" },
      { price: 97,  size: 7.5,  side: "bid" },
    ]
    const frame = await renderToFrame(10, 4, (ctx, root) => {
      const d = new DepthLadder(ctx, {
        width: 10, height: 4,
        levels,
        maxSize: 10,
      })
      root.add(d)
      return d
    })
    expect(frame).toMatchSnapshot()
  })

  test("auto-derived maxSize scales to largest level", async () => {
    const levels: DepthLevel[] = [
      { price: 100, size: 100, side: "bid" },
      { price: 99,  size: 50,  side: "bid" },
      { price: 98,  size: 25,  side: "bid" },
    ]
    const frame = await renderToFrame(8, 3, (ctx, root) => {
      const d = new DepthLadder(ctx, {
        width: 8, height: 3,
        levels,
        // no maxSize — auto-derive
      })
      root.add(d)
      return d
    })
    expect(frame).toMatchSnapshot()
  })
})
