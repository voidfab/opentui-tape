import { describe, expect, test } from "bun:test"
import { Candle, LineChart } from "../../src/index.ts"
import { renderToFrame } from "./helpers.ts"

describe("LineChart visual", () => {
  test("renders connected braille line rather than candle dashes", async () => {
    const frame = await renderToFrame(16, 6, (ctx, root) => {
      const line = new LineChart(ctx, {
        width: 16,
        height: 6,
        data: [100, 101, 99, 102, 100, 103, 101],
        scale: { min: 99, max: 103 },
      })
      root.add(line)
      return line
    })

    expect(frame).toMatchSnapshot()
    expect(frame).not.toContain("─ ─")
  })

  test("hidden overlay does not blank a candle underneath", async () => {
    const frame = await renderToFrame(8, 5, (ctx, root) => {
      const candle = new Candle(ctx, {
        width: 8,
        height: 5,
        bars: [
          { ts: 0, open: 100, high: 102, low: 99, close: 101 },
          { ts: 1, open: 101, high: 103, low: 100, close: 102 },
        ],
        scale: { min: 99, max: 103 },
      })
      const line = new LineChart(ctx, {
        width: 8,
        height: 5,
        data: [],
        scale: { min: 99, max: 103 },
      })
      line.visible = false
      root.add(candle)
      root.add(line)
      return line
    })

    expect(frame).toMatchSnapshot()
    expect(frame.trim()).not.toBe("")
  })
})
