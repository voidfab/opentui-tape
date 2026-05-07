/**
 * Visual snapshot tests for Candle.
 *
 * These render a Candle Renderable into a real OpenTUI test buffer and
 * snapshot the resulting character grid. The intent is to catch regressions
 * in geometry (cell placement, body/wick alignment, sub-cell precision)
 * before they reach the demo.
 *
 * Snapshots are stored in `__snapshots__/` and reviewed on update.
 */

import { test, expect, describe } from "bun:test"
import { Candle } from "../../src/index.ts"
import type { OHLC } from "../../src/index.ts"
import { renderToFrame } from "./helpers.ts"

describe("Candle visual", () => {
  test("flat doji series renders a horizontal line", async () => {
    const bars: OHLC[] = Array.from({ length: 8 }, (_, i) => ({
      ts: i,
      open: 100, high: 100, low: 100, close: 100,
    }))

    const frame = await renderToFrame(20, 8, (ctx, root) => {
      const c = new Candle(ctx, {
        width: 20, height: 8,
        bars,
        scale: { min: 99, max: 101 },
      })
      root.add(c)
      return c
    })
    expect(frame).toMatchSnapshot()
  })

  test("bull and bear bars render with distinct geometry", async () => {
    const bars: OHLC[] = [
      { ts: 0, open: 99.5, high: 100.5, low: 99.4, close: 100.3 }, // bull
      { ts: 1, open: 100.3, high: 100.4, low: 99.6, close: 99.7 }, // bear
      { ts: 2, open: 99.7, high: 100.0, low: 99.5, close: 99.9 },  // bull
    ]
    const frame = await renderToFrame(12, 10, (ctx, root) => {
      const c = new Candle(ctx, {
        width: 12, height: 10,
        bars,
        scale: { min: 99, max: 101 },
      })
      root.add(c)
      return c
    })
    expect(frame).toMatchSnapshot()
  })

  test("sub-cell wick precision — long wicks at boundaries", async () => {
    const bars: OHLC[] = [
      { ts: 0, open: 100.0, high: 100.95, low: 99.05, close: 100.0 },
      { ts: 1, open: 100.0, high: 100.50, low: 99.50, close: 100.0 },
    ]
    const frame = await renderToFrame(10, 10, (ctx, root) => {
      const c = new Candle(ctx, {
        width: 10, height: 10,
        bars,
        scale: { min: 99, max: 101 },
      })
      root.add(c)
      return c
    })
    expect(frame).toMatchSnapshot()
  })

  test("bars are right-anchored when fewer bars than columns", async () => {
    const bars: OHLC[] = [
      { ts: 0, open: 100, high: 100.2, low: 99.8, close: 100.1 },
    ]
    const frame = await renderToFrame(8, 6, (ctx, root) => {
      const c = new Candle(ctx, {
        width: 8, height: 6,
        bars,
        scale: { min: 99, max: 101 },
      })
      root.add(c)
      return c
    })
    expect(frame).toMatchSnapshot()
  })
})
