import { test, expect, describe } from "bun:test"
import { Sparkline } from "../../src/index.ts"
import { renderToFrame } from "./helpers.ts"

describe("Sparkline visual", () => {
  test("ascending ramp resolves through eighth-blocks", async () => {
    const data = Array.from({ length: 16 }, (_, i) => i / 15)
    const frame = await renderToFrame(20, 4, (ctx, root) => {
      const s = new Sparkline(ctx, {
        width: 20, height: 4,
        data,
        scale: { min: 0, max: 1 },
      })
      root.add(s)
      return s
    })
    expect(frame).toMatchSnapshot()
  })

  test("flat series at midpoint", async () => {
    const data = Array.from({ length: 8 }, () => 50)
    const frame = await renderToFrame(10, 4, (ctx, root) => {
      const s = new Sparkline(ctx, {
        width: 10, height: 4,
        data,
        scale: { min: 0, max: 100 },
      })
      root.add(s)
      return s
    })
    expect(frame).toMatchSnapshot()
  })

  test("right-anchored when fewer points than columns", async () => {
    const frame = await renderToFrame(12, 3, (ctx, root) => {
      const s = new Sparkline(ctx, {
        width: 12, height: 3,
        data: [10, 50, 90],
        scale: { min: 0, max: 100 },
      })
      root.add(s)
      return s
    })
    expect(frame).toMatchSnapshot()
  })
})
