/**
 * Visual snapshot tests for Candle in `style: "box"` mode.
 *
 * These verify the heavy/light box-drawing variant (┃╻╹╽╿│╷╵) renders
 * the same canonical OHLC fixtures used by the default block-style suite,
 * so snapshots can be compared side-by-side when reviewing visual choices.
 */

import { test, expect, describe } from "bun:test"
import { Candle } from "../../src/index.ts"
import type { OHLC } from "../../src/index.ts"
import { renderToFrame } from "./helpers.ts"

describe("Candle visual — box style", () => {
  test("bull and bear bars render with heavy/light box glyphs", async () => {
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
        style: "box",
      })
      root.add(c)
      return c
    })
    expect(frame).toMatchSnapshot()
  })

  test("sub-cell wick precision uses ╷/╵ at endpoints", async () => {
    const bars: OHLC[] = [
      { ts: 0, open: 100.0, high: 100.95, low: 99.05, close: 100.0 },
      { ts: 1, open: 100.0, high: 100.50, low: 99.50, close: 100.0 },
    ]
    const frame = await renderToFrame(10, 10, (ctx, root) => {
      const c = new Candle(ctx, {
        width: 10, height: 10,
        bars,
        scale: { min: 99, max: 101 },
        style: "box",
      })
      root.add(c)
      return c
    })
    expect(frame).toMatchSnapshot()
  })

  test("flat doji series renders horizontal heavy line", async () => {
    const bars: OHLC[] = Array.from({ length: 8 }, (_, i) => ({
      ts: i,
      open: 100, high: 100, low: 100, close: 100,
    }))
    const frame = await renderToFrame(20, 8, (ctx, root) => {
      const c = new Candle(ctx, {
        width: 20, height: 8,
        bars,
        scale: { min: 99, max: 101 },
        style: "box",
      })
      root.add(c)
      return c
    })
    expect(frame).toMatchSnapshot()
  })

  test("body↔wick boundary uses ╽/╿ smooth-join glyphs", async () => {
    const bars: OHLC[] = [
      // High wick + body in middle + low wick — every transition glyph
      // exercised in one bar.
      { ts: 0, open: 99.7, high: 100.95, low: 99.05, close: 100.3 },
    ]
    const frame = await renderToFrame(3, 10, (ctx, root) => {
      const c = new Candle(ctx, {
        width: 3, height: 10,
        bars,
        scale: { min: 99, max: 101 },
        style: "box",
      })
      root.add(c)
      return c
    })
    expect(frame).toMatchSnapshot()
  })
})

describe("Candle visual — OHLC bar style", () => {
  test("bar style renders open-left and close-right ticks", async () => {
    const bars: OHLC[] = [
      { ts: 0, open: 99.4, high: 100.3, low: 99.4, close: 100.3 },
      { ts: 1, open: 100.3, high: 100.3, low: 99.5, close: 99.5 },
      { ts: 2, open: 99.5, high: 100.6, low: 99.5, close: 100.6 },
    ]
    const frame = await renderToFrame(10, 8, (ctx, root) => {
      const c = new Candle(ctx, {
        width: 10,
        height: 8,
        bars,
        scale: { min: 99, max: 101 },
        style: "bar",
      })
      root.add(c)
      return c
    })
    expect(frame).toMatchSnapshot()
  })
})
