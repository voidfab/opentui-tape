import { test, expect, describe } from "bun:test"
import { YAxis } from "../../src/renderables/YAxis.ts"
import { renderToFrame } from "./helpers.ts"

describe("YAxis — silhouette", () => {
  test("renders price labels and connector at default spacing", async () => {
    const frame = await renderToFrame(12, 13, (ctx, root) => {
      const y = new YAxis(ctx, {
        width: 12,
        height: 13,
        scale: { min: 90, max: 102 },
        tickSpacing: 4,
        precision: 2,
      })
      root.add(y)
      return y
    })
    expect(frame).toMatchSnapshot()
  })

  test("auto precision picks 2 decimals for a 10-wide span", async () => {
    const frame = await renderToFrame(12, 13, (ctx, root) => {
      const y = new YAxis(ctx, {
        width: 12,
        height: 13,
        scale: { min: 90, max: 100 },
        tickSpacing: 4,
        precision: "auto",
      })
      root.add(y)
      return y
    })
    expect(frame).toMatchSnapshot()
  })

  test("dense spacing labels every 2 rows", async () => {
    const frame = await renderToFrame(12, 11, (ctx, root) => {
      const y = new YAxis(ctx, {
        width: 12,
        height: 11,
        scale: { min: 0, max: 100 },
        tickSpacing: 2,
        precision: 0,
      })
      root.add(y)
      return y
    })
    expect(frame).toMatchSnapshot()
  })

  test("connector-only mode (no labels)", async () => {
    const frame = await renderToFrame(2, 8, (ctx, root) => {
      const y = new YAxis(ctx, {
        width: 2,
        height: 8,
        scale: { min: 0, max: 1 },
        tickSpacing: 99,
        labelWidth: 0,
        drawAxis: true,
      })
      root.add(y)
      return y
    })
    expect(frame).toMatchSnapshot()
  })
})
