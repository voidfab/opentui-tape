import { describe, expect, test } from "bun:test"
import { LivePriceLine } from "../../src/index.ts"
import { renderToFrame } from "./helpers.ts"

describe("LivePriceLine visual", () => {
  test("in-range price draws a dotted guide and right label", async () => {
    const frame = await renderToFrame(24, 5, (ctx, root) => {
      const line = new LivePriceLine(ctx, {
        width: 24,
        height: 5,
        price: 101.25,
        scale: { min: 100, max: 102 },
      })
      root.add(line)
      return line
    })
    expect(frame).toMatchSnapshot()
  })

  test("price above range clamps to top row by default", async () => {
    const frame = await renderToFrame(18, 4, (ctx, root) => {
      const line = new LivePriceLine(ctx, {
        width: 18,
        height: 4,
        price: 105,
        scale: { min: 100, max: 102 },
      })
      root.add(line)
      return line
    })
    expect(frame).toMatchSnapshot()
  })

  test("clamp=false hides out-of-range prices", async () => {
    const frame = await renderToFrame(18, 4, (ctx, root) => {
      const line = new LivePriceLine(ctx, {
        width: 18,
        height: 4,
        price: 99,
        scale: { min: 100, max: 102 },
        clamp: false,
      })
      root.add(line)
      return line
    })
    expect(frame).toMatchSnapshot()
  })

  test("narrow widths omit the label but keep the guide", async () => {
    const frame = await renderToFrame(6, 3, (ctx, root) => {
      const line = new LivePriceLine(ctx, {
        width: 6,
        height: 3,
        price: 101.25,
        scale: { min: 100, max: 102 },
      })
      root.add(line)
      return line
    })
    expect(frame).toMatchSnapshot()
  })
})
