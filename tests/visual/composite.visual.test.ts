/**
 * Composite snapshots — exercise the demo's full layout.
 *
 * The first test pins the *aligned* layout: candle and sparkline share a
 * left flex column so their right edges line up, with the depth ladder
 * fixed-width on the right. This is the regression net for the bug found
 * at checkpoint 3 where the volume bars extended past the candle's right
 * edge.
 */

import { test, expect, describe } from "bun:test"
import { BoxRenderable } from "@opentui/core"
import { Candle, DepthLadder, Sparkline } from "../../src/index.ts"
import type { OHLC, DepthLevel } from "../../src/index.ts"
import { renderToFrame } from "./helpers.ts"

const BARS: OHLC[] = [
  { ts: 0, open: 99.6, high: 100.2, low: 99.5, close: 100.1 },
  { ts: 1, open: 100.1, high: 100.3, low: 99.9, close: 100.0 },
  { ts: 2, open: 100.0, high: 100.4, low: 99.8, close: 100.3 },
  { ts: 3, open: 100.3, high: 100.5, low: 100.0, close: 100.1 },
  { ts: 4, open: 100.1, high: 100.2, low: 99.7, close: 99.9 },
  { ts: 5, open: 99.9, high: 100.1, low: 99.6, close: 100.0 },
]

const LEVELS: DepthLevel[] = [
  { price: 100.5, size: 8,  side: "ask" },
  { price: 100.4, size: 5,  side: "ask" },
  { price: 100.3, size: 3,  side: "ask" },
  { price: 100.2, size: 4,  side: "bid" },
  { price: 100.1, size: 7,  side: "bid" },
  { price: 100.0, size: 10, side: "bid" },
]

const VOLUME = [4, 7, 5, 8, 6, 3, 4, 9, 7, 5, 6, 8]

describe("demo composite layout", () => {
  test("candle + sparkline share width, depth ladder is right-aligned", async () => {
    const frame = await renderToFrame(40, 14, (ctx, root) => {
      const contentRow = new BoxRenderable(ctx, {
        flexDirection: "row",
        width: "100%",
        height: 14,
      })
      root.add(contentRow)

      const leftCol = new BoxRenderable(ctx, {
        flexDirection: "column",
        flexGrow: 1,
        height: "100%",
      })
      contentRow.add(leftCol)

      const candle = new Candle(ctx, {
        width: "100%", flexGrow: 1,
        bars: BARS,
        scale: { min: 99.4, max: 100.6 },
      })
      leftCol.add(candle)

      const spark = new Sparkline(ctx, {
        width: "100%", height: 4,
        data: VOLUME,
        scale: { min: 0, max: 10 },
      })
      leftCol.add(spark)

      const depth = new DepthLadder(ctx, {
        width: 12, height: "100%",
        levels: LEVELS,
        maxSize: 10,
        marginLeft: 1,
      })
      contentRow.add(depth)

      return contentRow
    })
    expect(frame).toMatchSnapshot()
  })

  test("candle and sparkline share their last column", async () => {
    /**
     * Asserts the alignment property directly: the rightmost non-empty
     * column in the candle row must equal the rightmost non-empty column
     * in the sparkline row, accounting for the fixed-width depth panel
     * on the right.
     */
    const frame = await renderToFrame(40, 14, (ctx, root) => {
      const contentRow = new BoxRenderable(ctx, {
        flexDirection: "row",
        width: "100%",
        height: 14,
      })
      root.add(contentRow)

      const leftCol = new BoxRenderable(ctx, {
        flexDirection: "column",
        flexGrow: 1,
        height: "100%",
      })
      contentRow.add(leftCol)

      // Use full-width data so every column has ink.
      const fullCandle: OHLC[] = Array.from({ length: 30 }, (_, i) => ({
        ts: i, open: 100, high: 100.1, low: 99.9, close: 100,
      }))
      const fullVolume: number[] = Array.from({ length: 30 }, () => 5)

      const candle = new Candle(ctx, {
        width: "100%", flexGrow: 1,
        bars: fullCandle,
        scale: { min: 99, max: 101 },
      })
      leftCol.add(candle)

      const spark = new Sparkline(ctx, {
        width: "100%", height: 3,
        data: fullVolume,
        scale: { min: 0, max: 10 },
      })
      leftCol.add(spark)

      const depth = new DepthLadder(ctx, {
        width: 12, height: "100%",
        levels: [{ price: 100, size: 5, side: "bid" }],
        maxSize: 5,
        marginLeft: 1,
      })
      contentRow.add(depth)

      return contentRow
    })

    const lines = frame.split("\n")
    // Find the candle's right edge and the sparkline's right edge.
    // Both should end at the same column — the depth panel's left edge
    // (depth has marginLeft 1, so column index `width - 12 - 1 = 27`).
    // Candle/spark right edges therefore both at index 26.
    function lastInkColumn(line: string): number {
      let last = -1
      for (let i = 0; i < line.length; i++) {
        if (line[i] !== " ") last = i
      }
      return last
    }

    // Pick a row from each region. Candle takes rows 0..(height-3-1), spark
    // takes the last 3.
    const candleRow = lines[5]    // mid-candle
    const sparkRow  = lines[12]   // mid-sparkline
    expect(candleRow).toBeDefined()
    expect(sparkRow).toBeDefined()

    const candleRight = lastInkColumn(candleRow!)
    const sparkRight  = lastInkColumn(sparkRow!)
    expect(sparkRight).toBe(candleRight)
  })
})
