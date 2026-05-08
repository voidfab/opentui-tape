import { describe, expect, test } from "bun:test"
import { LineChart } from "../../src/index.ts"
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
})
